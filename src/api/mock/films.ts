import { STYLE_BY_ID } from "@/presets/styles";
import type { Frame, Storyboard } from "@/film/types";

/**
 * Fixtures. The brand film is recut from the segment list of Chumps_video.mp4.
 * Tallyport is a made-up product, used only for examples.
 */

export const TALLYPORT_SCREENS: Record<string, string> = {
  "tallyport-gate": "/examples/tallyport-gate.webp",
  "tallyport-yard": "/examples/tallyport-yard.webp",
};

export const BRAND_FILM: Storyboard = {
  name: "Chumps Motion Lab",
  bpm: 120,
  style: "custom",
  look: {
    ground: "#e9f1fb",
    ink: "#111822",
    accent: "#3459e8",
    second: "#bfcbda",
    voice: "grotesk",
    texture: "none",
    movement: "snappy",
  },
  notes: "",
  shots: [
    { id: "b1", kind: "mascot", style: "draw", text: "You made a thing.", beats: 5 },
    { id: "b2", kind: "mascot", style: "sew", text: "Sew it.", beats: 4 },
    { id: "b3", kind: "mascot", style: "print", text: "Print it.", beats: 4 },
    { id: "b4", kind: "mascot", style: "build", text: "Build it.", beats: 4 },
    { id: "b5", kind: "mascot", style: "pour", text: "Pour it.", beats: 4 },
    { id: "b6", kind: "mascot", style: "machine", text: "Machine it.", beats: 4 },
    { id: "b7", kind: "split", text: "LAUNCH", beats: 6 },
    { id: "b8", kind: "end", text: "Launch films in any style you can name.", note: "Chumps Motion Lab", beats: 7 },
  ],
};

export const HERO_LOOP: Storyboard = {
  ...BRAND_FILM,
  shots: [{ id: "h1", kind: "split", text: "LAUNCH", beats: 8 }],
};

const TALLYPORT_BASE = { name: "Tallyport", link: "tallyport.example", bpm: 118 } as const;

export const TALLYPORT_FEATURE: Storyboard = {
  ...TALLYPORT_BASE,
  style: "print",
  notes: STYLE_BY_ID.print.direction,
  shots: [
    { id: "t1", kind: "title", text: "Still counting boxes on a clipboard?", prop: "doc", beats: 6 },
    { id: "t2", kind: "title", text: "Meet Tallyport.", beats: 4 },
    { id: "t3", kind: "screen", text: "Every box, counted at the gate.", screen: "tallyport-gate", beats: 6 },
    { id: "t4", kind: "points", text: "One list for everyone", points: ["Live count", "Photo of each box", "Who signed it"], beats: 7 },
    { id: "t5", kind: "screen", text: "See the whole yard.", screen: "tallyport-yard", beats: 5 },
    { id: "t6", kind: "end", text: "Tallyport", note: "Know what is in the yard.", beats: 5 },
  ],
};

export const TALLYPORT_PREVIEW: Storyboard = {
  ...TALLYPORT_BASE,
  style: "pour",
  notes: STYLE_BY_ID.pour.direction,
  shots: [
    { id: "p1", kind: "title", text: "Count every box at the gate.", prop: "box", beats: 6 },
    { id: "p2", kind: "screen", text: "Live, from any phone.", screen: "tallyport-gate", beats: 6 },
    { id: "p3", kind: "points", text: "", points: ["Snap it", "Count it", "Share it"], beats: 6 },
    { id: "p4", kind: "end", text: "Tallyport", note: "Know what is in the yard.", beats: 5 },
  ],
};

export const TALLYPORT_PROCESS: Storyboard = {
  ...TALLYPORT_BASE,
  style: "build",
  notes: STYLE_BY_ID.build.direction,
  shots: [
    { id: "m1", kind: "title", text: "What is in the yard tonight?", prop: "box", beats: 5 },
    { id: "m2", kind: "screen", text: "Every box, counted at the gate.", screen: "tallyport-gate", beats: 6 },
    { id: "m3", kind: "screen", text: "See the whole yard.", screen: "tallyport-yard", beats: 5 },
    { id: "m4", kind: "end", text: "Tallyport", note: "Know what is in the yard.", beats: 5 },
  ],
};

export interface WorkFilm {
  use: string;
  title: string;
  board: Storyboard;
  frame: Frame;
}

/** Only uses that have a real film are listed. */
export const WORK: WorkFilm[] = [
  { use: "Launch", title: "Chumps Motion Lab", board: BRAND_FILM, frame: "16:9" },
  { use: "Feature", title: "Tallyport", board: TALLYPORT_FEATURE, frame: "16:9" },
  { use: "Hero loop", title: "Chumps Motion Lab", board: HERO_LOOP, frame: "16:9" },
  { use: "App preview", title: "Tallyport", board: TALLYPORT_PREVIEW, frame: "9:16" },
];
