import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type { Attachment, Film, FilmChange, FilmRecord, Message, Project, ProjectChange, Version } from "@/api/types";
import type { Format, StyleId } from "@/presets/styles";
import type { NewFilm } from "./films";
import { copyWork, dropWork, worksOf } from "./studio/works";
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
    .slice(0, 1000);
}

export async function createFilm(visitor: string, film: NewFilm) {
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

/** What the engine made for a film that is gone, or for a version of it, goes too, unless some film still stands on the same files. */
async function dropUnused(works: string[]): Promise<void> {
  const names = await readdir(FOLDER).catch(() => [] as string[]);
  const films = await Promise.all(names.filter((n) => n.endsWith(".json")).map((n) => readJson<Stored>(join(FOLDER, n))));
  const used = new Set(films.flatMap((s) => (s ? worksOf(s) : [])));
  for (const work of works) if (!used.has(work)) await dropWork(work);
}

export async function changeFilm(visitor: string, id: string, change: FilmChange): Promise<boolean> {
  return inTurn(id, async () => {
    const stored = await mine(visitor, id);
    if (!stored) return false;
    const { name, style, format, pinned, archived, project, remove } = change;
    const stoodOn = worksOf(stored);
    // Tidying the list does not make a film newer.
    const worked = Boolean(style || format || change.messages || change.versions || change.attachments || remove);
    stored.film = {
      ...stored.film,
      ...(name && { name }),
      ...(style && { style }),
      ...(format && { format }),
      ...(pinned !== undefined && { pinned: pinned || undefined }),
      ...(archived !== undefined && { archived: archived || undefined }),
      ...(project !== undefined && { project: project ?? undefined }),
      ...(worked && { updatedAt: new Date().toISOString() }),
    };
    stored.messages = merge<Message>(without(stored.messages, remove?.messages), change.messages);
    stored.versions = merge<Version>(without(stored.versions, remove?.versions), change.versions).sort((a, b) => a.number - b.number);
    stored.attachments = merge<Attachment>(without(stored.attachments, remove?.attachments), change.attachments);
    await writeJson(file(id), stored);
    if (remove?.versions?.length) await dropUnused(stoodOn);
    return true;
  });
}

export async function deleteFilm(visitor: string, id: string): Promise<boolean> {
  return inTurn(id, async () => {
    const stored = await mine(visitor, id);
    if (!stored) return false;
    await rm(file(id), { force: true });
    await dropUnused(worksOf(stored));
    return true;
  });
}

export async function copyFilm(visitor: string, id: string, as: string): Promise<Film | null> {
  const stored = await inTurn(id, () => mine(visitor, id));
  if (!stored || (await readJson(file(as)))) return null;
  const now = new Date().toISOString();
  const next = await copyWork(stored);
  const film: Film = { ...stored.film, id: as, name: `Copy of ${stored.film.name}`.slice(0, 160), pinned: undefined, archived: undefined, updatedAt: now };
  await inTurn(as, () => writeJson(file(as), { ...next, visitor, film }));
  return film;
}

/* ---------------------------------------------------------------- projects */

type StoredProject = Project & { visitor: string };

const PROJECTS = join(DATA, "film-projects");
const projectFile = (id: string) => join(PROJECTS, `${id.replace(/[^\w-]/g, "")}.json`);
const plain = ({ visitor: _, ...project }: StoredProject): Project => project;

export async function listProjects(visitor: string): Promise<Project[]> {
  const names = await readdir(PROJECTS).catch(() => [] as string[]);
  const all = await Promise.all(names.filter((n) => n.endsWith(".json")).map((n) => readJson<StoredProject>(join(PROJECTS, n))));
  return all
    .filter((p): p is StoredProject => p?.visitor === visitor)
    .map(plain)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createProject(visitor: string, project: Pick<Project, "id" | "name" | "notes" | "pictures">): Promise<void> {
  await inTurn(project.id, async () => {
    if (await readJson(projectFile(project.id))) return;
    const now = new Date().toISOString();
    await writeJson(projectFile(project.id), { ...project, visitor, createdAt: now, updatedAt: now } satisfies StoredProject);
  });
}

export async function changeProject(visitor: string, id: string, change: ProjectChange): Promise<boolean> {
  return inTurn(id, async () => {
    const stored = await readJson<StoredProject>(projectFile(id));
    if (stored?.visitor !== visitor) return false;
    await writeJson(projectFile(id), { ...stored, ...change, updatedAt: new Date().toISOString() });
    return true;
  });
}

export async function deleteProject(visitor: string, id: string): Promise<boolean> {
  const stored = await readJson<StoredProject>(projectFile(id));
  if (stored?.visitor !== visitor) return false;
  for (const film of await listFilms(visitor)) if (film.project === id) await changeFilm(visitor, film.id, { project: null });
  await inTurn(id, () => rm(projectFile(id), { force: true }));
  return true;
}
