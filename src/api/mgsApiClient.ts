import type { Storyboard } from "@/film/types";
import type { StyleId } from "@/presets/styles";
import { checkFilm, type CheckResult } from "./mock/check";
import { lookNotes, readLook } from "./mock/look";
import { fitLength, planFilm, type Plan } from "./mock/planner";
import { CAN_DO, reviseFilm, type Revision } from "./mock/revise";
import { filmSeconds } from "@/film/timing";
import { newId, PlainError, type Attachment, type Film, type FilmChange, type FilmRecord, type Project, type ProjectChange, type SiteFacts } from "./types";
import { readColours } from "./videoFrames";

/**
 * Films are saved through this app's own API. The planning and checking here are
 * the built-in Demo; films made by Chumps Motion go through studioClient.ts.
 */

const KEY = "chumps-visitor";
let visitor = "";

/** A random id that keeps one visitor's films apart from another's. */
function visitorId(): string {
  if (visitor) return visitor;
  try {
    visitor = localStorage.getItem(KEY) ?? "";
    if (!visitor) localStorage.setItem(KEY, (visitor = newId()));
  } catch {
    visitor ||= newId();
  }
  return visitor;
}

async function call<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let answer: Response;
  try {
    answer = await fetch(path, {
      method: init.method ?? "GET",
      headers: { "x-visitor": visitorId(), ...(init.body !== undefined && { "content-type": "application/json" }) },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: init.signal,
      cache: "no-store",
    });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new PlainError("The connection dropped. Check your network, then retry.");
  }
  const data = (await answer.json().catch(() => null)) as (T & { error?: string }) | null;
  // The status says whether trying again could ever help.
  if (!answer.ok || !data) throw Object.assign(new PlainError(data?.error ?? "Something went wrong on our side. Retry in a moment."), { status: answer.status });
  return data;
}

export const listFilms = async () => (await call<{ films: Film[] }>("/api/films")).films;
export const loadFilm = (id: string) => call<FilmRecord>(`/api/films/${id}`);
export const createFilm = ({ id, name, style, format, project }: Film) =>
  call("/api/films", { method: "POST", body: { id, name, style, format, project } });
export const deleteFilm = (id: string) => call(`/api/films/${id}`, { method: "DELETE" });
export const copyFilm = async (id: string, as: string) => (await call<{ film: Film }>(`/api/films/${id}/copy`, { method: "POST", body: { id: as } })).film;
export const listProjects = async () => (await call<{ projects: Project[] }>("/api/projects")).projects;
export const createProject = ({ id, name, notes, pictures }: Project) => call("/api/projects", { method: "POST", body: { id, name, notes, pictures } });
export const saveProject = (id: string, change: ProjectChange) => call(`/api/projects/${id}`, { method: "PATCH", body: change });
export const deleteProject = (id: string) => call(`/api/projects/${id}`, { method: "DELETE" });
export const saveFilm = (id: string, change: FilmChange) => call(`/api/films/${id}`, { method: "PATCH", body: change });
export const readLink = (link: string, signal: AbortSignal) =>
  call<SiteFacts>("/api/link", { method: "POST", body: { link }, signal });

interface Ask {
  text: string;
  style: StyleId;
  attachments: Attachment[];
  site?: SiteFacts;
}

const productPictures = (attachments: Attachment[]) =>
  attachments.filter((a) => a.use === "product").flatMap((a) => a.pictures.map((p) => p.id));

const lookPictures = (attachments: Attachment[]) => attachments.filter((a) => a.use === "look").flatMap((a) => a.pictures);

const likes = (attachments: Attachment[]) =>
  attachments.filter((a) => a.use === "look" && a.note.trim()).map((a) => a.note.trim());

export async function planStoryboard(ask: Ask): Promise<Plan> {
  return planFilm({
    brief: ask.text,
    style: ask.style,
    site: ask.site,
    screens: productPictures(ask.attachments),
    likes: likes(ask.attachments),
    palette: await readColours(lookPictures(ask.attachments)),
  });
}

/** Apply a typed change, new pictures or a new reference to an existing storyboard. */
export async function reviseStoryboard(board: Storyboard, ask: Ask): Promise<Revision | { ask: string }> {
  const change = ask.text.trim() ? reviseFilm(board, ask.text) : null;
  let next = change?.board ?? board;
  const said = change ? [change.reply] : [];

  const screens = productPictures(ask.attachments);
  if (screens.length) {
    const seconds = filmSeconds(next);
    const shots = [...next.shots];
    const at = shots.at(-1)?.kind === "end" ? shots.length - 1 : shots.length;
    shots.splice(at, 0, ...screens.map((screen) => ({ id: newId(), kind: "screen" as const, text: "", screen, beats: 5 })));
    next = { ...next, shots };
    fitLength(next, seconds + screens.length * 2.4);
    said.push(screens.length === 1 ? "I added your picture as a new shot." : `I added your ${screens.length} pictures as new shots.`);
  }

  const notes = likes(ask.attachments);
  const colours = await readColours(lookPictures(ask.attachments));
  if (notes.length || colours.length) {
    const result = readLook(notes.join(". "), colours);
    if (result.found) {
      next = { ...next, style: "custom", look: result.look, accent: undefined, notes: lookNotes(result, notes) };
      said.push(`The look is now ${result.say}.`);
    } else {
      next = { ...next, notes: [next.notes, ...notes.map((note) => `- You said: ${note}`)].join("\n") };
      said.push("I saved that as a style note.");
    }
  }
  return said.length ? { board: next, format: change?.format, reply: said.join(" ") } : { ask: CAN_DO };
}

export async function checkStoryboard(board: Storyboard, attachments: Attachment[]): Promise<CheckResult> {
  return checkFilm(board, new Set(attachments.flatMap((a) => a.pictures.map((p) => p.id))));
}
