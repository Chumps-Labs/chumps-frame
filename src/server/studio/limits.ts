import { AI_SHORT } from "@/api/progress";
import type { EngineAi } from "@/api/studioTypes";
import type { Session } from "./sessions";

/**
 * A plan answers only so many requests at a time and in an hour. Being refused is not a failure: the app asks fewer things at
 * once, waits as long as it is told to, and goes on. Only when the wait would be long does the run stop, and says for how long.
 */

const REFUSED = /\b429\b|\b529\b|too many requests|rate.?limit|usage limit|limit reached|hit your .*limit|quota|overloaded|at capacity|resource.?exhausted/i;
const LONGEST = 12 * 60_000;
const WAITS = [20, 45, 90, 150, 240, 300];
/** How many questions one AI gets at once, from all films together, as long as it does not refuse. */
const MOST = 4;
/** After this long without a refusal, one more is tried. */
const CALM = 3 * 60_000;

interface Gate {
  most: number;
  busy: number;
  /** Nothing is asked before this. */
  until: number;
  /** When one more at once was last allowed. */
  raised: number;
  waiting: (() => void)[];
}
const shared = globalThis as typeof globalThis & { chumpsGates?: Map<EngineAi, Gate> };
const gates = (shared.chumpsGates ??= new Map<EngineAi, Gate>());
const gateOf = (ai: EngineAi): Gate => {
  if (!gates.has(ai)) gates.set(ai, { most: MOST, busy: 0, until: 0, raised: 0, waiting: [] });
  return gates.get(ai)!;
};

/** How long the service says to wait, in milliseconds. */
export function waitAsked(message: string): number | undefined {
  const unit = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;
  const spans = [...message.matchAll(/(\d+(?:\.\d+)?)\s*(d(?:ays?)?|h(?:ours?|rs?)?|m(?:in(?:ute)?s?)?|s(?:ec(?:ond)?s?)?)(?![a-z])/gi)];
  const said = /(?:try again|retry|resets?|available|wait)[^.]{0,60}$/i;
  let total = 0;
  for (const m of spans) if (total || said.test(message.slice(0, m.index))) total += Number(m[1]) * unit[m[2][0].toLowerCase() as keyof typeof unit];
  return total || undefined;
}

export const isRefusal = (message: string) => REFUSED.test(message);

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((done, fail) => {
    if (signal?.aborted) return fail(new DOMException("Stopped", "AbortError"));
    const timer = setTimeout(done, ms);
    signal?.addEventListener("abort", () => (clearTimeout(timer), fail(new DOMException("Stopped", "AbortError"))), { once: true });
  });

const spoken = (ms: number) => (ms < 90_000 ? `${Math.max(5, Math.round(ms / 1000))} seconds` : ms < 5_400_000 ? `${Math.round(ms / 60_000)} minutes` : ms < 129_600_000 ? `${Math.round(ms / 3_600_000)} hours` : `${Math.round(ms / 86_400_000)} days`);

/** Runs one request to a plan or service, in its turn, and again after a refusal. */
export async function politely<T>(ai: EngineAi, session: Session | undefined, signal: AbortSignal | undefined, act: () => Promise<T>): Promise<T> {
  const gate = gateOf(ai);
  const who = AI_SHORT[ai];
  let waited = 0;
  for (let refused = 0; ; ) {
    while (gate.busy >= gate.most) await new Promise<void>((go) => gate.waiting.push(go));
    gate.busy++;
    let error: Error;
    try {
      const wait = gate.until - Date.now();
      if (wait > 0) await sleep(wait, signal);
      const answer = await act();
      if (session) session.waiting = undefined;
      if (gate.most < MOST && Date.now() - Math.max(gate.until, gate.raised) > CALM) {
        gate.most++;
        gate.raised = Date.now();
        gate.waiting.shift()?.();
      }
      return answer;
    } catch (e) {
      error = e as Error;
    } finally {
      gate.busy--;
      gate.waiting.shift()?.();
    }
    if (signal?.aborted || !isRefusal(error.message)) throw error;
    const told = waitAsked(error.message);
    const wait = Math.max(told ?? 0, WAITS[Math.min(refused, WAITS.length - 1)] * 1000);
    gate.most = Math.max(1, Math.floor(gate.most / 2));
    refused++;
    console.warn(`${who} refused, asked again in ${Math.round(wait / 1000)} s, ${gate.most} at once: ${error.message.slice(0, 220)}`);
    if (waited + wait > LONGEST) {
      if (session) session.waiting = undefined;
      throw new Error(`${who.charAt(0).toUpperCase()}${who.slice(1)} has reached its limit for now${told ? ` and asks to wait ${spoken(told)}` : ""}. Everything made so far is kept. Send “continue” later to go on from here, or pick another model or AI.`);
    }
    waited += wait;
    gate.until = Date.now() + wait;
    if (session) session.waiting = { until: gate.until, why: `${who} is limiting requests` };
  }
}
