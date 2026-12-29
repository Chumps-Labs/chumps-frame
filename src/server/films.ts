import type { FilmChange } from "@/api/types";

/**
 * Where films are saved. Plain files on this computer by default, so nothing
 * else has to run; set FRAME_STORE=postgres to use the database instead.
 */

export const usesDatabase = () => process.env.FRAME_STORE === "postgres";

/** The database driver is only loaded when the database is chosen. */
const store = () => (usesDatabase() ? import("./filmsDb") : import("./filmsFile"));

/** The random id a browser keeps for itself. It separates visitors until there is a real sign-in. */
export function visitorOf(request: Request): string | null {
  const value = request.headers.get("x-visitor") ?? "";
  return /^[0-9a-f-]{36}$/i.test(value) ? value : null;
}

export const listFilms = async (visitor: string) => (await store()).listFilms(visitor);
export const createFilm = async (visitor: string, film: { id: string; name: string; style: string; format: string }) =>
  (await store()).createFilm(visitor, film);
export const readFilm = async (visitor: string, id: string) => (await store()).readFilm(visitor, id);
/** Save whatever changed. Returns false when the film is not this visitor's. */
export const changeFilm = async (visitor: string, id: string, change: FilmChange) => (await store()).changeFilm(visitor, id, change);
