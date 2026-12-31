import { join } from "node:path";
import { STUDIO, readJson, writeJson } from "./local";

/**
 * A film that was stopped, by a limit, an error or the person, keeps its project: the next message goes on in it instead of
 * beginning again, whichever AI it is sent to.
 */
export interface Unfinished {
  project: string;
  dir: string;
  /** What had been said when it was begun. */
  text: string;
  name: string;
  /** Its name and colours could not be chosen yet. */
  unnamed?: boolean;
}

const file = join(STUDIO, "unfinished.json");
const all = async () => (await readJson<Record<string, Unfinished>>(file)) ?? {};

export async function begun(filmId: string, film: Unfinished) {
  const films = { ...(await all()), [filmId]: film };
  // Only the latest matter; older projects stay on disk all the same.
  await writeJson(file, Object.fromEntries(Object.entries(films).slice(-40)));
}
export async function finished(filmId: string) {
  const films = await all();
  delete films[filmId];
  await writeJson(file, films);
}

const ONLY_GO_ON = /^(?:(?:ok(?:ay)?|yes|please|now|just|then)[\s,]*)*(?:continue|go on|keep going|carry on|resume|retry(?: it)?|try(?: it)? again|again|proceed|go|do it|fix it|start)?(?:[\s,]*(?:please|now|then))?[\s.!]*$/i;

/** The stopped film of this chat, and what to make: what was asked before, with anything new that has been said since. */
export async function toResume(filmId: string, text: string): Promise<(Unfinished & { same: boolean }) | null> {
  const was = (await all())[filmId];
  if (!was) return null;
  // The chat sends all that was said. A message on its own is added to that: what was asked first is never lost.
  // What is only said again is not new.
  const before = new Set(was.text.split("\n").map((l) => l.trim().toLowerCase()));
  const added = (text.startsWith(was.text) ? text.slice(was.text.length) : text).split("\n").map((l) => l.trim()).filter((l) => l && !ONLY_GO_ON.test(l) && !before.has(l.toLowerCase()));
  return { ...was, text: added.length ? `${was.text}\n${added.join("\n")}` : was.text, same: !added.length };
}
