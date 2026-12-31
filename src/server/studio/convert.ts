import type { EngineBrand, EngineData, EngineShot, EngineVideo } from "@/api/studioTypes";
import type { Shot, ShotKind, Storyboard } from "@/film/types";
import { secondsToSay } from "@/api/story";
import type { Format, StyleId } from "@/presets/styles";

/** Between the engine's video.json and the storyboard the dashboard shows and edits. */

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
  story: "Scene",
  stage: "Scene in 3D",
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
  story: [165, 4],
  stage: [60, 3],
};

/** A film made of things signs itself: its last shot carries the logo, the name, its line and the next step. */
const signOf = (shot: EngineShot) => (shot.type === "stage" && shot.sign && typeof shot.sign === "object" ? (shot.sign as { line?: string; next?: string }) : undefined);
/** The lines of a shot of things, each with its own place in the picture. */
interface Placed {
  say: string;
  at?: string;
  size?: string;
  when?: number;
}
const placedIn = (shot: EngineShot) => (Array.isArray(shot.words) ? (shot.words as unknown[]).filter((w): w is Placed => typeof (w as Placed)?.say === "string") : []);

const str = (value: unknown) => (typeof value === "string" ? value : "");
const list = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

function words(shot: EngineShot): Pick<Shot, "text" | "note"> {
  const sign = signOf(shot);
  if (sign) return { text: str(sign.next), note: str(sign.line) };
  switch (shot.type) {
    case "statement":
    case "ui-layers":
    case "device":
    case "prop":
      return { text: list(shot.lines).join("\n") };
    case "stage":
      return { text: placedIn(shot).map((w) => w.say).join("\n") };
    case "metric":
      return { text: str(shot.label) };
    case "end-card":
      return { text: str(shot.cta), note: str(shot.tagline) };
    case "custom":
      // A drawn shot's words sit in quotes in its description; show those rather than the description.
      return { text: str(shot.shows).match(/“([^”]+)”/)?.[1]?.replaceAll(" / ", "\n") ?? str(shot.shows) };
    case "story":
      return { text: saidIn(shot).map((l) => l.text).join("\n") };
    default:
      return { text: str(shot.caption) };
  }
}

interface Said {
  by: string;
  text: string;
  how?: string;
}
const saidIn = (shot: EngineShot) => (Array.isArray(shot.lines) ? (shot.lines as unknown[]).filter((l): l is Said => typeof (l as Said)?.text === "string") : []);

/** Where a scene of a story is and who is in it: "Close, market at night: Dou". */
function sceneLabel(shot: EngineShot, names: Map<string, string>): string {
  const people = (Array.isArray(shot.cast) ? (shot.cast as { who: string }[]) : []).map((p) => names.get(p.who) ?? p.who);
  const frame = { over: "Over the shoulder", low: "From below", high: "From above", place: "The place" }[str(shot.frame)] ?? str(shot.frame);
  return `${frame.charAt(0).toUpperCase()}${frame.slice(1)}, ${str(shot.place)}${shot.time && shot.time !== "day" ? ` at ${shot.time}` : ""}${people.length ? `: ${people.join(", ")}` : ""}`;
}

/** What is seen in a shot of things: "Kettle, 12 × cup". */
function stageLabel(shot: EngineShot): string {
  const things = (Array.isArray(shot.things) ? (shot.things as { is: string; many?: number }[]) : []).map((t) => `${t.many && t.many > 1 ? `${t.many} × ` : ""}${t.is.replaceAll("-", " ")}`);
  return [...new Set(things)].slice(0, 3).join(", ").replace(/^./, (c) => c.toUpperCase()) || "Big words";
}

const labelOf = (shot: EngineShot, names: Map<string, string>) =>
  signOf(shot) ? LABEL["end-card"] : shot.type === "stage" ? stageLabel(shot) :
  shot.type === "metric" ? `${LABEL.metric}: ${str(shot.prefix)}${shot.value}${str(shot.suffix)}` : shot.type === "story" ? sceneLabel(shot, names) : (LABEL[shot.type] ?? shot.type);

export function boardFrom(engine: EngineData, style: StyleId): Storyboard {
  const cast = (engine.video.story as { cast?: { id: string; name: string }[] } | undefined)?.cast ?? [];
  const names = new Map(cast.map((c) => [c.id, c.name]));
  return {
    name: engine.brand.name,
    bpm: engine.video.music?.bpm ?? 120,
    style,
    notes: "",
    engine,
    shots: engine.video.shots.map((shot) => ({
      id: shot.id,
      kind: signOf(shot) ? "end" : (KIND[shot.type] ?? "title"),
      label: labelOf(shot, names),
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
function withWords(shot: EngineShot, edited: Shot, bpm: number): EngineShot {
  const limit = LIMIT[shot.type] ?? [60, 1];
  const all = lines(edited.text, limit);
  const next: EngineShot = { ...shot, beats: Math.min(shot.type === "custom" || shot.type === "story" ? 96 : 48, Math.max(2, Math.round(edited.beats))) };
  const optional = (key: string, value: string | undefined) => (value ? (next[key] = value) : delete next[key]);
  switch (shot.type) {
    case "stage": {
      if (signOf(shot)) {
        const [line, step] = [edited.note?.trim().slice(0, 60), all[0]?.slice(0, 50)];
        next.sign = { ...(line && { line }), ...(step && { next: step }) };
        break;
      }
      // Each line keeps its place in the picture, and a picture may well say it alone.
      const before = placedIn(shot);
      if (all.length || (Array.isArray(shot.things) && shot.things.length)) next.words = all.map((say, i) => ({ ...(before[i] ?? { at: "auto", size: i ? "small" : "big", when: Math.min(0.6, 0.15 + i * 0.2) }), say }));
      break;
    }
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
    case "story": {
      // Each line keeps the one who says it; a new line is the narrator's.
      const before = saidIn(shot);
      if (before.map((l) => l.text).join("\n") === edited.text) break;
      next.lines = all.map((text, i) => ({ by: before[i]?.by ?? "narrator", how: before[i]?.how ?? "says", text }));
      next.beats = Math.min(96, Math.max(next.beats, Math.ceil(((secondsToSay(all) + 0.25) * bpm) / 60)));
      break;
    }
    default:
      optional("caption", all[0]);
  }
  return next;
}

/** A shot added by hand: in a story, one more moment in the place before it; in a film of things, words alone in the room before it. */
function newShot(engine: EngineData, edited: Shot): EngineShot {
  const { shots, story } = engine.video;
  const room = shots.findLast((s) => s.type === "stage" && !signOf(s));
  if (room) return { ...room, id: edited.id, beats: edited.beats, things: [], words: [{ say: "New line", at: "auto", size: "big", when: 0.1 }] } as EngineShot;
  if (!story) return { id: edited.id, type: "statement", beats: edited.beats, lines: ["New line"] };
  const near = shots.at(-1);
  return { ...near, id: edited.id, type: "story", beats: edited.beats, title: undefined, window: undefined, lines: [] } as EngineShot;
}

/** The engine's files with the storyboard's edits in them: order, removed and added shots, words and lengths. */
export function applyBoard(engine: EngineData, board: Storyboard): { video: EngineVideo; brand: EngineBrand } {
  const byId = new Map(engine.video.shots.map((shot) => [shot.id, shot]));
  const shots = board.shots.map((edited) =>
    withWords(byId.get(edited.id) ?? newShot(engine, edited), edited, engine.video.music?.bpm ?? 120),
  );
  const name = board.name.trim().slice(0, 40) || engine.brand.name;
  return { video: { ...engine.video, shots }, brand: { ...engine.brand, name } };
}

export const secondsOf = (video: EngineVideo) =>
  Math.round(video.shots.reduce((total, shot) => total + shot.beats, 0) * (60 / (video.music?.bpm ?? 120)));
