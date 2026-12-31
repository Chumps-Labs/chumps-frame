import { join } from "node:path";
import { changeJson, STUDIO, readJson } from "./local";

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

type All = Record<string, Unfinished>;

/** Only the latest matter; older projects stay on disk all the same. */
export const begun = (filmId: string, film: Unfinished) =>
  changeJson<All>(file, (films) => Object.fromEntries(Object.entries({ ...films, [filmId]: film }).slice(-40)));
export const finished = (filmId: string) =>
  changeJson<All>(file, (films) => {
    const { [filmId]: _, ...rest } = films ?? {};
    return rest;
  });

const ONLY_GO_ON = /^(?:(?:ok(?:ay)?|yes|please|now|just|then)[\s,]*)*(?:continue|go on|keep going|carry on|resume|retry(?: it)?|try(?: it)? again|again|proceed|go|do it|fix it|start)?(?:[\s,]*(?:please|now|then))?[\s.!]*$/i;

const linesOf = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

/**
 * The stopped film of this chat, and what to make: what was asked before, with anything new that has been said since.
 * Nothing, if what was asked has been taken back or put in other words: then it is another film.
 */
export async function toResume(filmId: string, text: string): Promise<(Unfinished & { same: boolean }) | null> {
  const was = (await readJson<All>(file))?.[filmId];
  if (!was) return null;
  // The chat sends all that was said. "Continue" on its own means the film as it was asked for.
  const now = new Set(linesOf(text).map((l) => l.toLowerCase()));
  if (!linesOf(text).every((l) => ONLY_GO_ON.test(l)) && !linesOf(was.text).every((l) => now.has(l.toLowerCase()))) return null;
  // What is only said again is not new.
  const before = new Set(linesOf(was.text).map((l) => l.toLowerCase()));
  const added = linesOf(text.startsWith(was.text) ? text.slice(was.text.length) : text).filter((l) => !ONLY_GO_ON.test(l) && !before.has(l.toLowerCase()));
  return { ...was, text: added.length ? `${was.text}\n${added.join("\n")}` : was.text, same: !added.length };
}
