import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Film, FilmChange, FilmRecord, Project, ProjectChange } from "@/api/types";
import { newId } from "@/api/types";
import { getDb } from "@/db";
import { attachments, films, messages, projects, versions } from "@/db/schema";
import type { Format, StyleId } from "@/presets/styles";
import type { NewFilm } from "./films";
import { copyWork, dropWork, worksOf } from "./studio/works";

/** Films kept in PostgreSQL. Used when FRAME_STORE is "postgres"; see films.ts. */

const toFilm = (row: typeof films.$inferSelect): Film => ({
  id: row.id,
  name: row.name,
  style: row.style as StyleId,
  format: row.format as Format,
  updatedAt: new Date(row.updatedAt).toISOString(),
  ...(row.pinned && { pinned: true }),
  ...(row.archived && { archived: true }),
  ...(row.project && { project: row.project }),
});

export async function listFilms(visitor: string): Promise<Film[]> {
  const rows = await getDb().select().from(films).where(eq(films.visitor, visitor)).orderBy(desc(films.updatedAt)).limit(1000);
  return rows.map(toFilm);
}

export async function createFilm(visitor: string, film: NewFilm) {
  await getDb().insert(films).values({ ...film, visitor }).onConflictDoNothing();
}

const owned = (visitor: string, id: string) => and(eq(films.id, id), eq(films.visitor, visitor));

export async function readFilm(visitor: string, id: string): Promise<FilmRecord | null> {
  const db = getDb();
  const [row] = await db.select().from(films).where(owned(visitor, id)).limit(1);
  if (!row) return null;
  const [said, cuts, added] = await Promise.all([
    db.select().from(messages).where(eq(messages.filmId, id)).orderBy(asc(messages.createdAt)),
    db.select().from(versions).where(eq(versions.filmId, id)).orderBy(asc(versions.number)),
    db.select().from(attachments).where(eq(attachments.filmId, id)).orderBy(asc(attachments.createdAt)),
  ]);
  return {
    film: toFilm(row),
    messages: said.map((m) => ({ id: m.id, at: new Date(m.createdAt).toISOString(), body: m.body })),
    versions: cuts.map((v) => ({
      id: v.id,
      number: v.number,
      at: new Date(v.createdAt).toISOString(),
      why: v.why,
      rendered: v.rendered,
      board: v.board,
    })),
    attachments: added.map((a) => ({
      id: a.id,
      kind: a.kind as FilmRecord["attachments"][number]["kind"],
      use: a.use as FilmRecord["attachments"][number]["use"],
      name: a.name,
      link: a.link ?? undefined,
      note: a.note,
      pictures: a.pictures,
    })),
  };
}

/** Save whatever changed, in one transaction. Returns false when the film is not this visitor's. */
/** What the engine made for a film that is gone, or for a version of it, goes too, unless some film still stands on the same files. */
async function dropUnused(works: string[]): Promise<void> {
  for (const work of works) {
    const [other] = await getDb().select({ id: versions.id }).from(versions).where(sql`${versions.board} -> 'engine' ->> 'project' = ${work}`).limit(1);
    if (!other) await dropWork(work);
  }
}

export async function changeFilm(visitor: string, id: string, change: FilmChange): Promise<boolean> {
  const before = change.remove?.versions?.length ? await readFilm(visitor, id) : null;
  const saved = await getDb().transaction(async (tx) => {
    const { name, style, format, pinned, archived, project } = change;
    // Tidying the list does not make a film newer.
    const worked = Boolean(style || format || change.messages || change.versions || change.attachments || change.remove);
    const updated = await tx
      .update(films)
      .set({
        ...(name && { name }),
        ...(style && { style }),
        ...(format && { format }),
        ...(pinned !== undefined && { pinned }),
        ...(archived !== undefined && { archived }),
        ...(project !== undefined && { project }),
        updatedAt: worked ? sql`now()` : films.updatedAt,
      })
      .where(owned(visitor, id))
      .returning({ id: films.id });
    if (!updated.length) return false;

    const { remove } = change;
    if (remove?.messages?.length) await tx.delete(messages).where(and(eq(messages.filmId, id), inArray(messages.id, remove.messages)));
    if (remove?.versions?.length) await tx.delete(versions).where(and(eq(versions.filmId, id), inArray(versions.id, remove.versions)));
    if (remove?.attachments?.length) await tx.delete(attachments).where(and(eq(attachments.filmId, id), inArray(attachments.id, remove.attachments)));

    for (const m of change.messages ?? []) {
      await tx
        .insert(messages)
        .values({ id: m.id, filmId: id, body: m.body, createdAt: m.at })
        .onConflictDoUpdate({ target: messages.id, set: { body: m.body }, setWhere: eq(messages.filmId, id) });
    }
    for (const v of change.versions ?? []) {
      await tx
        .insert(versions)
        .values({ id: v.id, filmId: id, number: v.number, why: v.why, rendered: v.rendered, board: v.board, createdAt: v.at })
        .onConflictDoUpdate({
          target: versions.id,
          set: { board: v.board, why: v.why, rendered: v.rendered },
          setWhere: eq(versions.filmId, id),
        });
    }
    for (const a of change.attachments ?? []) {
      await tx
        .insert(attachments)
        .values({ id: a.id, filmId: id, kind: a.kind, use: a.use, name: a.name, link: a.link, note: a.note, pictures: a.pictures })
        .onConflictDoUpdate({
          target: attachments.id,
          set: { use: a.use, note: a.note, pictures: a.pictures },
          setWhere: eq(attachments.filmId, id),
        });
    }
    return true;
  });
  if (saved && before) await dropUnused(worksOf(before));
  return saved;
}

export async function deleteFilm(visitor: string, id: string): Promise<boolean> {
  const db = getDb();
  const record = await readFilm(visitor, id);
  if (!record) return false;
  await db.delete(films).where(owned(visitor, id));
  await dropUnused(worksOf(record));
  return true;
}

export async function copyFilm(visitor: string, id: string, as: string): Promise<Film | null> {
  const record = await readFilm(visitor, id);
  if (!record) return null;
  // Rows need ids of their own, and the chat points at its versions and pictures by id.
  let text = JSON.stringify(await copyWork(record));
  for (const { id: old } of [...record.messages, ...record.versions, ...record.attachments]) text = text.replaceAll(`"${old}"`, `"${newId()}"`);
  const next = JSON.parse(text) as FilmRecord;
  await createFilm(visitor, { id: as, name: `Copy of ${record.film.name}`.slice(0, 160), style: record.film.style, format: record.film.format, project: record.film.project });
  await changeFilm(visitor, as, { messages: next.messages, versions: next.versions, attachments: next.attachments });
  return (await readFilm(visitor, as))?.film ?? null;
}

const ownProject = (visitor: string, id: string) => and(eq(projects.id, id), eq(projects.visitor, visitor));

export async function listProjects(visitor: string): Promise<Project[]> {
  const rows = await getDb().select().from(projects).where(eq(projects.visitor, visitor)).orderBy(asc(projects.name));
  return rows.map(({ visitor: _, archived, ...p }) => ({ ...p, ...(archived && { archived }), createdAt: new Date(p.createdAt).toISOString(), updatedAt: new Date(p.updatedAt).toISOString() }));
}

export async function createProject(visitor: string, project: Pick<Project, "id" | "name" | "notes" | "pictures">): Promise<void> {
  await getDb().insert(projects).values({ ...project, visitor }).onConflictDoNothing();
}

export async function changeProject(visitor: string, id: string, change: ProjectChange): Promise<boolean> {
  const done = await getDb().update(projects).set({ ...change, updatedAt: sql`now()` }).where(ownProject(visitor, id)).returning({ id: projects.id });
  return done.length > 0;
}

export async function deleteProject(visitor: string, id: string): Promise<boolean> {
  return (await getDb().delete(projects).where(ownProject(visitor, id)).returning({ id: projects.id })).length > 0;
}
