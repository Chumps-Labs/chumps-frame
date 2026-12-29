import type { Attachment, Step } from "./types";
import type { Frame, Storyboard } from "@/film/types";
import type { Format, StyleId } from "@/presets/styles";

/** Shapes shared by the dashboard and the engine routes under /api/studio. */

/** Who plans the film. "demo" is the built-in mock planner and never reaches the server. */
export const AI_IDS = ["qwen", "claude", "chatgpt", "api", "claude-custom", "demo"] as const;
export type AiId = (typeof AI_IDS)[number];
export type EngineAi = Exclude<AiId, "demo">;

export interface AiProvider {
  id: EngineAi;
  name: string;
  ready: boolean;
  /** One plain line: what it is, or what to do to make it work. */
  note: string;
}

export interface StudioStatus {
  engine: boolean;
  providers: AiProvider[];
}

/** AI settings as the browser may see them. The key itself never leaves the server. */
export interface AiSettings {
  api: { url: string; model: string; hasKey: boolean };
  claudeModel: "sonnet" | "opus";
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
}

export interface PlanRequest {
  kind: "plan";
  filmId: string;
  ai: EngineAi;
  text: string;
  style: StyleId;
  format: Format;
  attachments: Attachment[];
  /** The version being changed, if the film already exists in the engine. */
  previous?: EngineData;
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
  board?: Storyboard;
  files?: RenderedFile[];
}

export interface RunView {
  id: string;
  filmId: string;
  kind: "plan" | "render";
  state: "running" | "done" | "failed" | "stopped";
  steps: Step[];
  /** What the current step is doing right now. */
  detail: string;
  percent: number | null;
  error?: string;
  result?: RunResult;
}

export const STUDIO_ROUTES = {
  status: "/api/studio/status",
  settings: "/api/studio/settings",
  runs: "/api/studio/runs",
  edit: "/api/studio/edit",
  logo: "/api/studio/logo",
} as const;
