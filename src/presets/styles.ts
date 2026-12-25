export type HouseStyleId = "draw" | "sew" | "print" | "build" | "pour" | "machine";
export type StyleId = HouseStyleId | "custom";
export type Format = "16:9" | "9:16" | "both";

interface HouseStyle {
  id: HouseStyleId;
  name: string;
  /** The direction.md preset sent with the film. */
  direction: string;
}

const direction = (name: string, lines: string[]) => [`# ${name}`, ...lines.map((line) => `- ${line}`)].join("\n");

export const HOUSE_STYLES: HouseStyle[] = [
  {
    id: "draw",
    name: "Draw it",
    direction: direction("Draw it", [
      "Ink lines on white paper. Nothing is filled unless it matters.",
      "Marker lettering, written on from left to right.",
      "Every line trembles slightly, eight drawings a second.",
      "Shots change when an ink edge crosses the page.",
      "Sound: pencil scratches and plucked strings.",
    ]),
  },
  {
    id: "sew",
    name: "Sew it",
    direction: direction("Sew it", [
      "Forest twill underneath, felt patches on top, white thread holding them down.",
      "Heavy slab letters with a stitch running inside each one.",
      "Letters are sewn on first and filled second.",
      "Shots change along a running stitch.",
      "Sound: soft mallets and thread ticks.",
    ]),
  },
  {
    id: "print",
    name: "Print it",
    direction: direction("Print it", [
      "Three inks on white stock: cobalt, magenta and yellow. Overlaps are allowed to mix.",
      "Tall condensed capitals, always slightly off register.",
      "Things stamp on. They do not float.",
      "Shots change through growing ink dots.",
      "Sound: a press thunk on every change.",
    ]),
  },
  {
    id: "build",
    name: "Build it",
    direction: direction("Build it", [
      "A night scene cut from card, in layers, with hard shadows.",
      "Chunky serif letters, each one its own piece of paper.",
      "Stop motion at twelve frames a second.",
      "Shots change when a new sheet slides in.",
      "Sound: wood taps and paper rustle.",
    ]),
  },
  {
    id: "pour",
    name: "Pour it",
    direction: direction("Pour it", [
      "Everything is wet, pink and glossy, with mint as the second colour.",
      "Fat round letters that drop in, squash and settle.",
      "Shapes stretch before they move and wobble after.",
      "Shots change when a new colour pours over the old one.",
      "Sound: drips and a rubbery bass.",
    ]),
  },
  {
    id: "machine",
    name: "Machine it",
    direction: direction("Machine it", [
      "Black brushed metal with one lime light.",
      "Tight capitals, engraved, with small mono labels.",
      "Hard starts and hard stops. No overshoot.",
      "Shots change through sliding shutters.",
      "Sound: servo clicks over a steady kick.",
    ]),
  },
];

export const STYLE_BY_ID = Object.fromEntries(HOUSE_STYLES.map((s) => [s.id, s])) as Record<HouseStyleId, HouseStyle>;

export const CUSTOM_STYLE_NAME = "My own style";

export function styleName(id: StyleId): string {
  return id === "custom" ? CUSTOM_STYLE_NAME : STYLE_BY_ID[id].name;
}

export function isHouseStyle(value: unknown): value is HouseStyleId {
  return typeof value === "string" && value in STYLE_BY_ID;
}

export function isStyleId(value: unknown): value is StyleId {
  return value === "custom" || isHouseStyle(value);
}
