import { PlainError } from "./types";
import { STUDIO_ROUTES, type AiSettings, type EngineData, type RunRequest, type RunView, type StudioStatus } from "./studioTypes";
import type { Storyboard } from "@/film/types";

/** The dashboard's door to the engine routes. */

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let answer: Response;
  try {
    answer = await fetch(path, { ...init, cache: "no-store", headers: { "content-type": "application/json" } });
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new PlainError("The app is not answering. Check that it is still running.");
  }
  const data = (await answer.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!answer.ok || !data) throw new PlainError(data?.error ?? "Something went wrong. Try again in a moment.");
  return data;
}

export const studioStatus = (fresh = false) => call<StudioStatus>(`${STUDIO_ROUTES.status}${fresh ? "?fresh" : ""}`);
export const startRun = (request: RunRequest & { palette?: string[] }) =>
  call<RunView>(STUDIO_ROUTES.runs, { method: "POST", body: JSON.stringify(request) });
export const readRun = (id: string) => call<RunView>(`${STUDIO_ROUTES.runs}/${id}`);
export const stopRun = (id: string) => call(`${STUDIO_ROUTES.runs}/${id}`, { method: "DELETE" });
export const editFilm = (engine: EngineData, board: Storyboard) =>
  call<EngineData>(STUDIO_ROUTES.edit, { method: "POST", body: JSON.stringify({ engine, board: { ...board, engine: undefined } }) });
export const uploadLogo = (engine: EngineData, data: string) =>
  call<EngineData>(STUDIO_ROUTES.logo, { method: "POST", body: JSON.stringify({ engine, data }) });
export const readAiSettings = () => call<AiSettings>(STUDIO_ROUTES.settings);
export const saveAiSettings = (next: { claudeModel?: "sonnet" | "opus"; api?: { url: string; model: string; key?: string } }) =>
  call<AiSettings>(STUDIO_ROUTES.settings, { method: "POST", body: JSON.stringify(next) });
