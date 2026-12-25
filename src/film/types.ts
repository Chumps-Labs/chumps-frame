import type { HouseStyleId, StyleId } from "@/presets/styles";

export type Frame = "16:9" | "9:16";

export const PROPS = {
  chart: "Chart",
  doc: "Document",
  bubble: "Messages",
  clock: "Clock",
  box: "Box",
  phone: "Phone",
  lock: "Lock",
  coin: "Coin",
  heart: "Heart",
  bolt: "Bolt",
  pin: "Map pin",
  search: "Search",
  calendar: "Calendar",
  people: "People",
  photo: "Photo",
  cursor: "Cursor",
} as const;
export type PropId = keyof typeof PROPS;

export type TypeVoice = "grotesk" | "mono" | "serif" | "slab" | "condensed" | "round" | "hand" | "pixel";
export type Texture = "none" | "grain" | "grid" | "dots" | "stars" | "lines";
export type Movement = "snappy" | "soft" | "stepped";

/** What "My own style" came out as, after reading the person's words and references. */
export interface Look {
  ground: string;
  ink: string;
  accent: string;
  second: string;
  voice: TypeVoice;
  texture: Texture;
  movement: Movement;
}

export type ShotKind = "title" | "points" | "screen" | "end" | "mascot" | "split";

export interface Shot {
  id: string;
  kind: ShotKind;
  text: string;
  note?: string;
  points?: string[];
  prop?: PropId;
  /** Id of a picture the person added. */
  screen?: string;
  beats: number;
  /** Only the brand film changes style between shots. */
  style?: HouseStyleId;
}

export interface Storyboard {
  name: string;
  link?: string;
  bpm: number;
  style: StyleId;
  look?: Look;
  /** Replaces the main colour of any style. */
  accent?: string;
  /** Style notes, kept as direction.md. */
  notes: string;
  shots: Shot[];
}
