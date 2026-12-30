import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type { Attachment, Film, FilmChange, FilmRecord, Message, Version } from "@/api/types";
import type { Format, StyleId } from "@/presets/styles";
import { DATA, readJson, writeJson } from "./studio/local";

/** Films kept as one file each on this computer, so no database is needed. */

type Stored = FilmRecord & { visitor: string };

const FOLDER = join(DATA, "films");
const file = (id: string) => join(FOLDER, `${id.replace(/[^\w-]/g, "")}.json`);

/* One change to a film at a time, so two saves never undo each other. */
const queue = new Map<string, Promise<unknown>>();
function inTurn<T>(id: string, act: () => Promise<T>): Promise<T> {
  const next = (queue.get(id) ?? Promise.resolve()).then(act, act);
  queue.set(id, next.catch(() => {}));
  return next;
}

export async function listFilms(visitor: string): Promise<Film[]> {
  const names = await readdir(FOLDER).catch(() => [] as string[]);
  const all = await Promise.all(names.filter((n) => n.endsWith(".json")).map((n) => readJson<Stored>(join(FOLDER, n))));
  return all
    .filter((s): s is Stored => s?.visitor === visitor)
    .map((s) => s.film)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 200);
}

export async function createFilm(visitor: string, film: { id: string; name: string; style: string; format: string }) {
  await inTurn(film.id, async () => {
    if (await readJson(file(film.id))) return;
    const stored: Stored = {
      visitor,
      film: { ...film, style: film.style as StyleId, format: film.format as Format, updatedAt: new Date().toISOString() },
      messages: [],
      versions: [],
      attachments: [],
    };
    await writeJson(file(film.id), stored);
  });
}

async function mine(visitor: string, id: string) {
  const stored = await readJson<Stored>(file(id));
  return stored?.visitor === visitor ? stored : null;
}

export async function readFilm(visitor: string, id: string): Promise<FilmRecord | null> {
  const stored = await mine(visitor, id);
  if (!stored) return null;
  const { film, messages, versions, attachments } = stored;
  return { film, messages, versions, attachments };
}

const without = <T extends { id: string }>(have: T[], ids: string[] | undefined): T[] => (ids?.length ? have.filter((item) => !ids.includes(item.id)) : have);

/** Replaces entries with the same id and adds the rest, keeping their order. */
function merge<T extends { id: string }>(have: T[], next: T[] | undefined): T[] {
  if (!next?.length) return have;
  const byId = new Map(next.map((item) => [item.id, item]));
  const kept = have.map((item) => byId.get(item.id) ?? item);
  return [...kept, ...next.filter((item) => !have.some((h) => h.id === item.id))];
}

export async function changeFilm(visitor: string, id: string, change: FilmChange): Promise<boolean> {
  return inTurn(id, async () => {
    const stored = await mine(visitor, id);
    if (!stored) return false;
    const { name, style, format, remove } = change;
    stored.film = { ...stored.film, ...(name && { name }), ...(style && { style }), ...(format && { format }), updatedAt: new Date().toISOString() };
    stored.messages = merge<Message>(without(stored.messages, remove?.messages), change.messages);
    stored.versions = merge<Version>(without(stored.versions, remove?.versions), change.versions).sort((a, b) => a.number - b.number);
    stored.attachments = merge<Attachment>(without(stored.attachments, remove?.attachments), change.attachments);
    await writeJson(file(id), stored);
    return true;
  });
}
