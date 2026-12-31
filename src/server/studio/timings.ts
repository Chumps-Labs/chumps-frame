import { join } from "node:path";
import { DEFAULT_TIMINGS } from "@/api/progress";
import { STUDIO, readJson, writeJson } from "./local";

/** How long steps really take here, so the estimates get better with every film. */

const FILE = join(STUDIO, "timings.json");

export async function timings(): Promise<Record<string, number>> {
  return { ...DEFAULT_TIMINGS, ...((await readJson<Record<string, number>>(FILE).catch(() => null)) ?? {}) };
}

let writing: Promise<unknown> = Promise.resolve();

/**
 * A running average that leans on the latest films. One film that took far longer or shorter than usual (the computer slept, the
 * engine started again) moves it a little and does not ruin every estimate after it.
 */
export function record(key: string, perUnit: number) {
  // Waiting for another film says nothing about this one.
  if (key === "wait" || !Number.isFinite(perUnit) || perUnit <= 0) return;
  writing = writing
    .then(async () => {
      const all = (await readJson<Record<string, number>>(FILE)) ?? {};
      const before = all[key];
      const usual = before ?? DEFAULT_TIMINGS[key];
      const took = usual === undefined ? perUnit : Math.min(usual * 3, Math.max(usual / 6, perUnit));
      all[key] = Math.round((before === undefined ? took : before * 0.5 + took * 0.5) * 100) / 100;
      await writeJson(FILE, all);
    })
    .catch(() => {});
}
