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

/** The engine went away in the middle of a job. */
class Lost extends Error {}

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
 *
 * If the engine ends in the middle of a job, npm run local starts it again, and the engine takes up its own unfinished job
 * under the same number, from what is already done. So the job is followed, not given twice; only an engine that has never
 * heard of it (its records were cleared) is given it once more.
 */
export async function command<T = Record<string, unknown>>(name: string, input: object, o: Asked = {}): Promise<Outcome<T>> {
  for (let again = 0; ; again++) {
    try {
      return await once<T>(name, input, o);
    } catch (error) {
      if (!(error instanceof Lost) || again === 2) throw error;
      await back(o.signal);
    }
  }
}

/** How a command is run. The lane is the queue it waits in: work for an AI on this computer never holds up work for a plan. */
interface Asked {
  signal?: AbortSignal;
  onProgress?: (line: string) => void;
  lane?: "local" | "plans";
}

/** Waits for the engine to answer again, for up to a minute. */
async function back(signal?: AbortSignal) {
  for (let waited = 0; !(await engineUp()); waited++) {
    if (waited === 30) throw offline();
    await sleep(2000, signal);
  }
}

async function once<T>(name: string, input: object, o: Asked): Promise<Outcome<T>> {
  const { body, status } = await http(`/v1/${name}${o.lane ? `?lane=${o.lane}` : ""}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    signal: o.signal,
  });
  let outcome = body as Outcome<T> & { job?: string };
  if (status === 202 && outcome.job) {
    // Whoever stops waiting for it does not want it: the engine is told, or it would go on for nobody and hold up the next film.
    const { job: mine } = outcome;
    o.signal?.addEventListener("abort", () => void http(`/v1/jobs/${mine}`, { method: "DELETE" }).catch(() => {}), { once: true });
    for (;;) {
      await sleep(1000, o.signal);
      const said = await http(`/v1/jobs/${outcome.job}`, { signal: o.signal }).catch((error: Error) => {
        if (o.signal?.aborted) throw error;
        return null;
      });
      if (!said) {
        await back(o.signal);
        continue;
      }
      const job = said.body as { status?: string; progress: string | null; outcome: Outcome<T> | null };
      if (!job?.status) throw new Lost("Chumps Motion stopped while it was working.");
      if (job.status === "queued") o.onProgress?.("queued");
      else if (job.progress) o.onProgress?.(job.progress);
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

export async function forget(project: string) {
  const { [project]: _, ...rest } = (await readJson<Record<string, string>>(REGISTRY)) ?? {};
  await writeJson(REGISTRY, rest);
}

export async function folderOf(project: string): Promise<string> {
  const dir = (await readJson<Record<string, string>>(REGISTRY))?.[project];
  if (!dir) throw new Error("That film's engine project is not on this computer.");
  return dir;
}
