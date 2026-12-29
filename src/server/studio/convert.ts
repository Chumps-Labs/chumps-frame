import type { EngineBrand, EngineData, EngineShot, EngineVideo } from "@/api/studioTypes";
import type { Shot, ShotKind, Storyboard } from "@/film/types";
import { isHouseStyle, type Format, type HouseStyleId, type StyleId } from "@/presets/styles";

/** Between the engine's video.json and the storyboard the dashboard shows and edits. */

/**
 * The engine look behind each house style. Four of them are made of hand-drawn,
 * sewn, printed or cut pictures, which the engine only gets right when a model
 * writes each shot's drawing; "drawn" turns that on.
 */
export const STYLE_LOOK: Record<HouseStyleId, { look: string; name: string; drawn: boolean }> = {
  draw: { look: "sketchbook", name: "Sketchbook", drawn: true },
  sew: { look: "needlework", name: "Needlework", drawn: true },
  print: { look: "print-shop", name: "Print shop", drawn: true },
  build: { look: "handmade", name: "Handmade", drawn: true },
  pour: { look: "gradient-pop", name: "Gradient pop", drawn: false },
  machine: { look: "machined", name: "Machined", drawn: false },
};

export const lookFor = (style: StyleId) => (isHouseStyle(style) ? STYLE_LOOK[style] : null);

export const formatsOf = (format: Format): string[] => (format === "both" ? ["16:9", "9:16"] : [format]);

const KIND: Record<string, ShotKind> = { statement: "title", ui: "screen", "ui-layers": "screen", device: "screen", clip: "screen", "end-card": "end" };

const LABEL: Record<string, string> = {
  statement: "Big words",
  ui: "Product screen",
  "ui-layers": "Screen in layers",
  metric: "Number",
  clip: "Recording",
  code: "Code change",
  device: "3D device",
  prop: "3D object",
  "end-card": "End card",
  custom: "Drawn scene",
};

/** Words per line and number of lines the engine allows for each shot type. */
const LIMIT: Record<string, [number, number]> = {
  statement: [40, 3],
  "ui-layers": [40, 3],
  device: [40, 3],
  prop: [40, 3],
  ui: [60, 1],
  clip: [60, 1],
  code: [60, 1],
  metric: [70, 1],
  "end-card": [50, 1],
  custom: [240, 4],
};

const str = (value: unknown) => (typeof value === "string" ? value : "");
const list = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

function words(shot: EngineShot): Pick<Shot, "text" | "note"> {
  switch (shot.type) {
    case "statement":
    case "ui-layers":
    case "device":
    case "prop":
      return { text: list(shot.lines).join("\n") };
    case "metric":
      return { text: str(shot.label) };
    case "end-card":
      return { text: str(shot.cta), note: str(shot.tagline) };
    case "custom":
      // A drawn shot's words sit in quotes in its description; show those rather than the description.
      return { text: str(shot.shows).match(/“([^”]+)”/)?.[1]?.replaceAll(" / ", "\n") ?? str(shot.shows) };
    default:
      return { text: str(shot.caption) };
  }
}

const labelOf = (shot: EngineShot) =>
  shot.type === "metric" ? `${LABEL.metric}: ${str(shot.prefix)}${shot.value}${str(shot.suffix)}` : (LABEL[shot.type] ?? shot.type);

export function boardFrom(engine: EngineData, style: StyleId): Storyboard {
  return {
    name: engine.brand.name,
    bpm: engine.video.music?.bpm ?? 120,
    style,
    notes: "",
    engine,
    shots: engine.video.shots.map((shot) => ({
      id: shot.id,
      kind: KIND[shot.type] ?? "title",
      label: labelOf(shot),
      limit: LIMIT[shot.type],
      locked: shot.type === "custom" || undefined,
      beats: shot.beats,
      ...words(shot),
    })),
  };
}

const lines = (text: string, [width, most]: [number, number]) =>
  text
    .split("\n")
    .map((line) => line.trim().slice(0, width))
    .filter(Boolean)
    .slice(0, most);

/** Writes the words and lengths from the dashboard back into one shot. */
function withWords(shot: EngineShot, edited: Shot): EngineShot {
  const limit = LIMIT[shot.type] ?? [60, 1];
  const all = lines(edited.text, limit);
  const next: EngineShot = { ...shot, beats: Math.min(shot.type === "custom" ? 96 : 48, Math.max(2, Math.round(edited.beats))) };
  const optional = (key: string, value: string | undefined) => (value ? (next[key] = value) : delete next[key]);
  switch (shot.type) {
    case "statement":
    case "ui-layers":
      if (all.length) next.lines = all;
      break;
    case "device":
    case "prop":
      next.lines = all;
      break;
    case "metric":
      if (all.length) next.label = all[0];
      break;
    case "end-card":
      if (all.length) next.cta = all[0];
      optional("tagline", edited.note?.trim().slice(0, 60));
      break;
    case "custom":
      break;
    default:
      optional("caption", all[0]);
  }
  return next;
}

/** The engine's files with the storyboard's edits in them: order, removed and added shots, words and lengths. */
export function applyBoard(engine: EngineData, board: Storyboard): { video: EngineVideo; brand: EngineBrand } {
  const byId = new Map(engine.video.shots.map((shot) => [shot.id, shot]));
  const shots = board.shots.map((edited) =>
    withWords(byId.get(edited.id) ?? { id: edited.id, type: "statement", beats: edited.beats, lines: ["New line"] }, edited),
  );
  const name = board.name.trim().slice(0, 40) || engine.brand.name;
  return { video: { ...engine.video, shots }, brand: { ...engine.brand, name } };
}

export const secondsOf = (video: EngineVideo) =>
  Math.round(video.shots.reduce((total, shot) => total + shot.beats, 0) * (60 / (video.music?.bpm ?? 120)));
