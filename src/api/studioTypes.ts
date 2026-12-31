import type { Attachment, Step } from "./types";
import type { Frame, Storyboard } from "@/film/types";
import type { Format, StyleId } from "@/presets/styles";

/** Shapes shared by the dashboard and the engine routes under /api/studio. */

/** Plans the person is signed in to on this computer, each through its own command-line tool. */
export const PLAN_AIS = ["chatgpt", "claude", "antigravity", "opencode", "claude-custom"] as const;
/** Services asked with the person's own key, each with a place of its own. "api" is any other address. */
export const KEY_AIS = ["openrouter", "openai", "anthropic", "google", "api"] as const;
export type KeyAi = (typeof KEY_AIS)[number];
export const isKeyAi = (id: string): id is KeyAi => (KEY_AIS as readonly string[]).includes(id);
/** Who plans the film. "demo" is the built-in mock planner and never reaches the server. */
export const AI_IDS = ["qwen", ...PLAN_AIS, ...KEY_AIS, "demo"] as const;
export type AiId = (typeof AI_IDS)[number];
export type EngineAi = Exclude<AiId, "demo">;

/** How hard a model thinks before it answers. */
export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];
export const EFFORT_NAMES: Record<Effort, string> = { low: "Low", medium: "Medium", high: "High", xhigh: "Extra high", max: "Max" };

export interface AiModel {
  id: string;
  name: string;
  note?: string;
  /** The levels it can be asked for; none when it has no such setting. */
  efforts: Effort[];
  /** It runs on this computer, which has room for one film at a time. */
  local?: boolean;
}

export interface AiProvider {
  id: EngineAi;
  name: string;
  ready: boolean;
  /** What it can be asked with, newest or best first. Empty when only the service knows. */
  models: AiModel[];
  /** The model and effort in use: the person's choice, or this AI's own ("" when it decides itself). */
  model: string;
  effort: Effort | "";
  /** One plain line: what it is, or what to do to make it work. */
  note: string;
  /** With the model picked, it runs on this computer. */
  local: boolean;
  /** Somebody chose that model; otherwise it is only the app's suggestion. */
  picked?: boolean;
  /** The model that was picked in this browser, if it is no longer offered. */
  gone?: string;
}

/** What one film is made with. */
export type ModelChoice = Omit<AiChoice, "ai">;

export interface StudioStatus {
  engine: boolean;
  providers: AiProvider[];
  /** This is the last known list; the new one is on its way. */
  checking?: boolean;
  /** Seconds each kind of step takes on this computer, for estimates. */
  timings: Record<string, number>;
}

/** AI settings as the browser may see them: which services have a key, and the address of "any other". A key never leaves the server. */
export interface AiSettings {
  keys: Record<KeyAi, boolean>;
  url: string;
}

/** A key typed in the app. Without one the key saved before is kept; `remove` forgets it. */
export interface KeyChange {
  ai: KeyAi;
  key?: string;
  url?: string;
  remove?: boolean;
}

/** The model and effort picked for one AI. Empty means its own default. */
export interface AiChoice {
  ai: EngineAi;
  model: string;
  effort: Effort | "";
}

export type EngineShot = { id: string; type: string; beats: number } & Record<string, unknown>;

export type EngineVideo = {
  title?: string;
  formats?: string[];
  style?: { look?: string } & Record<string, unknown>;
  music?: { bpm?: number } & Record<string, unknown>;
  shots: EngineShot[];
} & Record<string, unknown>;

export type EngineBrand = {
  name: string;
  logo: string;
  colours: { primary: string; accent: string; ink: string; paper: string };
} & Record<string, unknown>;

/** The engine's own record of one version of a film. */
export interface EngineData {
  project: string;
  video: EngineVideo;
  brand: EngineBrand;
  /** Shot id to the address of its still picture. */
  stills: Record<string, string>;
  /** When its things were as this version shows them. One that was built anew since then is put back before the film is drawn or changed. */
  at?: string;
}

export interface PlanRequest {
  kind: "plan";
  filmId: string;
  ai: EngineAi;
  /** The model and effort that stood beside Send. The film keeps them, whatever is picked for the next one. */
  choice?: ModelChoice;
  text: string;
  style: StyleId;
  format: Format;
  attachments: Attachment[];
  /** What the film's project says about itself, for a film that is new. */
  about?: string;
  /** The version being changed, if the film already exists in the engine. */
  previous?: EngineData;
  /** Another style was picked for it than the one it was made in. */
  restyle?: boolean;
}

export interface RenderRequest {
  kind: "render";
  filmId: string;
  format: Format;
  draft: boolean;
  engine: EngineData;
}

export type RunRequest = PlanRequest | RenderRequest;

export interface RenderedFile {
  frame: Frame;
  extension: "mp4";
  bytes: number;
  url: string;
}

export interface RunResult {
  /** A question back to the person, when more is needed before planning. */
  ask?: string;
  reply?: string;
  name?: string;
  /** The shape the words asked for, when it is not the one picked. */
  format?: Format;
  board?: Storyboard;
  files?: RenderedFile[];
}

export interface RunStep extends Step {
  /** Where its usual time is kept, and how many units it covers. */
  key: string;
  units: number;
  /** Seconds it usually takes here. */
  estimate: number;
  /** Seconds it has taken, for the current step and finished ones. */
  seconds?: number;
}

export interface RunView {
  id: string;
  filmId: string;
  kind: "plan" | "render";
  /** The AI making it, and whether that runs on this computer. */
  ai?: EngineAi;
  local?: boolean;
  state: "running" | "done" | "failed" | "stopped";
  steps: RunStep[];
  /** What the current step is doing right now. */
  detail: string;
  /** Overall, 0 to 100. */
  percent: number;
  /** Rough seconds left while running; null once it has ended. */
  left: number | null;
  elapsed: number;
  /** The current step is well past its usual time. */
  slow?: boolean;
  error?: string;
  result?: RunResult;
}

/** A film that is being made, or that was finished while nobody had it open. */
export interface FilmInWork {
  filmId: string;
  state: "running" | "done" | "failed";
  percent: number;
  /** The engine is still busy with the film before it. */
  waits: boolean;
  /** An AI on this computer is making it, so no other film can have that AI now. */
  local: boolean;
}

export const STUDIO_ROUTES = {
  status: "/api/studio/status",
  settings: "/api/studio/settings",
  runs: "/api/studio/runs",
  edit: "/api/studio/edit",
  logo: "/api/studio/logo",
} as const;
