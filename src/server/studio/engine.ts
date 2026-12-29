import { join } from "node:path";
import { ENGINE, STUDIO, readJson, sleep, writeJson } from "./local";

/** The Chumps Motion engine over its own HTTP API (`mgs serve`). Every command is the same one the engine's CLI runs. */

export interface Outcome<T = Record<string, unknown>> {
  status: "done" | "problems" | "usage" | "broke";
  data?: T;
  text?: string;
  problems?: string[];
  error?: string;
}

const offline = () => new Error("Chumps Motion is not running. Start it with: npm run local");

async function http(path: string, init?: RequestInit): Promise<{ status: number; body: unknown }> {
  let answer: Response;
  try {
    answer = await fetch(`${ENGINE}${path}`, { ...init, cache: "no-store" });
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw offline();
  }
  const text = await answer.text();
  try {
    return { status: answer.status, body: JSON.parse(text) };
  } catch {
    return { status: answer.status, body: text };
  }
}

export async function engineUp(): Promise<boolean> {
  try {
    const { body } = await http("/v1", { signal: AbortSignal.timeout(1500) });
    const commands = (body as { commands?: { name: string }[] }).commands ?? [];
    return ["new", "brief", "plan", "render", "storyboard", "save"].every((name) => commands.some((c) => c.name === name));
  } catch {
    return false;
  }
}

/**
 * Runs one engine command and waits for it. Long commands queue as jobs, which are followed until they finish.
 * "problems" is returned to the caller to decide on; wrong input or a crash throws.
 */
export async function command<T = Record<string, unknown>>(
  name: string,
  input: object,
  o: { signal?: AbortSignal; onProgress?: (line: string) => void } = {},
): Promise<Outcome<T>> {
  const { body, status } = await http(`/v1/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    signal: o.signal,
  });
  let outcome = body as Outcome<T> & { job?: string };
  if (status === 202 && outcome.job) {
    for (;;) {
      await sleep(1000, o.signal);
      const job = (await http(`/v1/jobs/${outcome.job}`, { signal: o.signal })).body as {
        status: string;
        progress: string | null;
        outcome: Outcome<T> | null;
      };
      if (job.progress) o.onProgress?.(job.progress);
      if (job.status === "finished") {
        outcome = job.outcome ?? { status: "broke", error: "The engine job ended without an answer." };
        break;
      }
    }
  }
  if (outcome.status === "usage" || outcome.status === "broke" || !outcome.status) {
    throw new Error(outcome.error || outcome.problems?.join("; ") || `The engine could not run ${name}.`);
  }
  return outcome;
}

/** A command that must come back clean. */
export async function must<T = Record<string, unknown>>(name: string, input: object, o?: Parameters<typeof command>[2]): Promise<T> {
  const outcome = await command<T>(name, input, o);
  if (outcome.status !== "done") throw new Error(outcome.text || `The engine could not run ${name}.`);
  return outcome.data as T;
}

export async function guide(topic: string): Promise<string> {
  const { body } = await http(`/v1/guide?topic=${encodeURIComponent(topic)}`);
  return String(body);
}

/* Where each project made here lives, so file requests can never point anywhere else. */
const REGISTRY = join(STUDIO, "projects.json");

export async function remember(project: string, dir: string) {
  const all = (await readJson<Record<string, string>>(REGISTRY)) ?? {};
  await writeJson(REGISTRY, { ...all, [project]: dir });
}

export async function folderOf(project: string): Promise<string> {
  const dir = (await readJson<Record<string, string>>(REGISTRY))?.[project];
  if (!dir) throw new Error("That film's engine project is not on this computer.");
  return dir;
}
