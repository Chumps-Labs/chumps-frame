import { cp, rm } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import type { FilmRecord } from "@/api/types";
import { folderOf, forget, remember } from "./engine";

/** The folders the engine works in, one for each film: which ones a film stands on, a second set for a copy, and their end. */

export const worksOf = (film: Pick<FilmRecord, "versions">): string[] => [
  ...new Set(film.versions.flatMap((v) => (v.board.engine ? [v.board.engine.project] : []))),
];

/** A copy gets folders of its own, so that a change to one film never shows in the other. */
export async function copyWork(film: FilmRecord): Promise<FilmRecord> {
  let text = JSON.stringify(film);
  for (const work of worksOf(film)) {
    const from = await folderOf(work).catch(() => null);
    if (!from) continue;
    const name = `${work.replace(/-c[0-9a-z]{5}$/, "")}-c${Math.random().toString(36).slice(2, 7).padEnd(5, "0")}`;
    const to = join(dirname(from), name);
    await cp(from, to, { recursive: true });
    await remember(name, to);
    text = text.replaceAll(`"project":"${work}"`, `"project":"${name}"`).replaceAll(`/api/studio/files/${work}/`, `/api/studio/files/${name}/`);
  }
  return JSON.parse(text) as FilmRecord;
}

/** Deletes one of the engine's project folders. Anything that does not look like one is left alone. */
export async function dropWork(work: string): Promise<void> {
  const dir = await folderOf(work).catch(() => null);
  if (!dir) return;
  const full = resolve(dir);
  if (basename(dirname(full)) !== "projects" || !full.split(sep).includes("motion") || basename(full) !== work) return;
  try {
    // The engine may be writing its last file there.
    await rm(full, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    await forget(work);
  } catch (error) {
    // The film itself is gone all the same.
    console.warn(`The folder of ${work} could not be deleted:`, (error as Error).message);
  }
}
