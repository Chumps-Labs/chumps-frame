export type HouseStyleId = "draw" | "sew" | "print" | "build" | "pour" | "machine";
/** Media the engine can film anything in, beside the six house styles. The site's mascot is not dressed in them. */
export type MediumId =
  | "chalk"
  | "crayon"
  | "watercolour"
  | "ink-wash"
  | "oil"
  | "engraving"
  | "woodcut"
  | "pop-art"
  | "papercut"
  | "lightbox"
  | "stained-glass"
  | "manga"
  | "anime"
  | "pixel"
  | "neon-sign"
  | "fireflies"
  | "hologram"
  | "blueprint"
  | "point-cloud"
  | "thermal"
  | "terminal"
  | "one-bit";
/** "In this town" says what is told, not how it is made: the AI finds the medium that suits the story. */
export type PickedStyleId = HouseStyleId | MediumId | "town";
export type StyleId = PickedStyleId | "custom";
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

interface Medium {
  id: MediumId | "town";
  name: string;
  direction: string;
  /** The house style whose cards and sound stand in for it where the engine is not there to film it. */
  near: HouseStyleId;
}

const medium = (id: Medium["id"], name: string, near: HouseStyleId, about: string): Medium => ({ id, name, near, direction: direction(name, [about]) });

/** The media in the groups they are shown in. */
export const MEDIA: { name: string; styles: Medium[] }[] = [
  {
    name: "By hand",
    styles: [
      medium("chalk", "Chalkboard", "draw", "Chalk on a dark board: lines that catch the grain, shapes rubbed in with the side of the stick."),
      medium("crayon", "Crayon", "draw", "Wax crayon on rough paper, drawn again and again, colour over the lines."),
      medium("watercolour", "Watercolour", "draw", "Thin washes on paper that pool at their edges, a few pencil lines, a handwritten note."),
      medium("ink-wash", "Ink wash", "draw", "A few loaded strokes of black ink on rice paper, much empty paper, one red."),
      medium("oil", "Oil paint", "build", "Thick strokes of a loaded brush that follow every form and catch the light."),
    ],
  },
  {
    name: "Printed and cut",
    styles: [
      medium("engraving", "Engraving", "print", "Tone made only of fine lines that bend round every form, coloured by hand."),
      medium("woodcut", "Woodcut", "print", "Cut in a black block: white is what the knife took away, with one colour."),
      medium("pop-art", "Pop art", "print", "Flat bright colour, round dots and heavy black lines, a little out of register."),
      medium("papercut", "Paper-cut", "build", "One sheet of red paper cut with small moons and teeth, lying on white."),
      medium("lightbox", "Paper lantern", "build", "Sheets of cut paper one behind another, with a warm light at the back."),
      medium("stained-glass", "Stained glass", "build", "Cut pieces of coloured glass in lead, lit from behind."),
    ],
  },
  {
    name: "Told",
    styles: [
      medium("town", "In this town", "build", "A story told by somebody who lives there: one strange thing is true, and what follows from it. The AI picks the medium."),
      medium("manga", "Manga", "print", "Black ink and dots with one colour, hard outlines, lines that rush at the middle."),
      medium("anime", "80s anime", "print", "Painted cels over an airbrushed sky, two hard tones, a glowing rim."),
      medium("pixel", "Pixel game", "print", "A sixteen-bit game: big pixels, few colours, words that type themselves."),
    ],
  },
  {
    name: "Light and screens",
    styles: [
      medium("neon-sign", "Neon sign", "machine", "Bent glass tubes on a dark brick wall, struck one after another."),
      medium("fireflies", "Fireflies", "machine", "Thousands of small warm lights that gather into things and drift apart."),
      medium("hologram", "Hologram", "machine", "The thing scanned into light above a dark stage."),
      medium("blueprint", "Blueprint", "draw", "White drafting lines on blue paper, with hatching and a title block."),
      medium("point-cloud", "Laser scan", "machine", "The world as measured points, found by a beam that sweeps."),
      medium("thermal", "Thermal", "machine", "Seen by its heat, from violet to white."),
      medium("terminal", "Terminal", "machine", "A green screen that draws everything with letters."),
      medium("one-bit", "One bit", "draw", "Two inks and no grey: a world of dots with drawn edges."),
    ],
  },
];

export const MEDIUM_BY_ID = Object.fromEntries(MEDIA.flatMap((group) => group.styles).map((m) => [m.id, m])) as Record<Medium["id"], Medium>;

/** Every style there is to pick, in the order shown. */
export const STYLES: { id: PickedStyleId; name: string; direction: string }[] = [...HOUSE_STYLES, ...MEDIA.flatMap((group) => group.styles)];

export const CUSTOM_STYLE_NAME = "My own style";

export function styleName(id: StyleId): string {
  return id === "custom" ? CUSTOM_STYLE_NAME : isHouseStyle(id) ? STYLE_BY_ID[id].name : MEDIUM_BY_ID[id].name;
}

export function isHouseStyle(value: unknown): value is HouseStyleId {
  return typeof value === "string" && value in STYLE_BY_ID;
}

export function isMedium(value: unknown): value is Medium["id"] {
  return typeof value === "string" && value in MEDIUM_BY_ID;
}

export function isStyleId(value: unknown): value is StyleId {
  return value === "custom" || isHouseStyle(value) || isMedium(value);
}

/** The house style that is nearest to a style, for what only the six have. */
export const houseStyleFor = (id: PickedStyleId): HouseStyleId => (isHouseStyle(id) ? id : MEDIUM_BY_ID[id].near);
