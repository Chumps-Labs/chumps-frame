import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { dirname, join, resolve } from "node:path";

/** Where this app keeps its own data. Git ignores it. */
export const DATA = resolve(/*turbopackIgnore: true*/ process.env.FRAME_DATA_DIR || ".local");
export const STUDIO = join(DATA, "studio");

export const ENGINE = (process.env.MGS_API_URL || "http://127.0.0.1:5110").replace(/\/(?:v1\/?)?$/, "");
export const QWEN = (process.env.MGS_MODEL_URL || "http://127.0.0.1:8081/v1").replace(/\/$/, "");

/**
 * The engine routes run commands on this computer and can spend the person's AI
 * plan, so only this app's own pages, opened on this computer, may call them.
 */
export function localOnly(request: Request): Response | null {
  const host = (request.headers.get("host") ?? "").toLowerCase();
  const name = host.replace(/:\d+$/, "");
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  const here = name === "127.0.0.1" || name === "localhost" || name === "[::1]";
  if (here && (!origin || origin.toLowerCase() === `http://${host}`) && site !== "cross-site" && site !== "same-site") return null;
  return Response.json({ error: "This only works from this computer." }, { status: 403 });
}

/** This app's own address, for the engine to call back on. */
export function selfOrigin(request: Request): string {
  const port = (request.headers.get("host") ?? "").match(/:(\d+)$/)?.[1] ?? "80";
  return `http://127.0.0.1:${port}`;
}

export async function readJson<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

/** Written beside the target first, so a crash never leaves half a file. */
export async function writeJson(path: string, value: unknown) {
  await mkdir(dirname(path), { recursive: true });
  const temp = `${path}.${randomUUID()}.tmp`;
  await writeFile(temp, JSON.stringify(value, null, 1));
  await rename(temp, path);
}

const shared = globalThis as typeof globalThis & { chumpsLines?: Map<string, Promise<unknown>> };
const lines = (shared.chumpsLines ??= new Map<string, Promise<unknown>>());

/** Changes what a file holds, one change after the other: two films begun at once would otherwise write over each other's entry. */
export function changeJson<T>(path: string, change: (was: T | null) => T): Promise<void> {
  const next = (lines.get(path) ?? Promise.resolve()).catch(() => {}).then(async () => writeJson(path, change(await readJson<T>(path))));
  lines.set(path, next);
  return next;
}

export const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((done, fail) => {
    if (signal?.aborted) return fail(new DOMException("Stopped", "AbortError"));
    const stop = () => {
      clearTimeout(timer);
      fail(new DOMException("Stopped", "AbortError"));
    };
    // A long run sleeps thousands of times on one signal, so nothing is left behind on it.
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", stop);
      done();
    }, ms);
    signal?.addEventListener("abort", stop, { once: true });
  });
