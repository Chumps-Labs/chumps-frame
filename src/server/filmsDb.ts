import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Film, FilmChange, FilmRecord } from "@/api/types";
import { getDb } from "@/db";
import { attachments, films, messages, versions } from "@/db/schema";
import type { Format, StyleId } from "@/presets/styles";

/** Films kept in PostgreSQL. Used when FRAME_STORE is "postgres"; see films.ts. */

const toFilm = (row: typeof films.$inferSelect): Film => ({
  id: row.id,
  name: row.name,
  style: row.style as StyleId,
  format: row.format as Format,
  updatedAt: new Date(row.updatedAt).toISOString(),
});

export async function listFilms(visitor: string): Promise<Film[]> {
  const rows = await getDb().select().from(films).where(eq(films.visitor, visitor)).orderBy(desc(films.updatedAt)).limit(200);
  return rows.map(toFilm);
}

export async function createFilm(visitor: string, film: { id: string; name: string; style: string; format: string }) {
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
export async function changeFilm(visitor: string, id: string, change: FilmChange): Promise<boolean> {
  return getDb().transaction(async (tx) => {
    const { name, style, format } = change;
    const updated = await tx
      .update(films)
      .set({ ...(name && { name }), ...(style && { style }), ...(format && { format }), updatedAt: sql`now()` })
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
}
