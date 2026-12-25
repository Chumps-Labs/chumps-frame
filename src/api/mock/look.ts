import { DEFAULT_LOOK } from "@/film/kits";
import type { Look } from "@/film/types";

/** Turns a person's own words, and the colours of their references, into a look. */

const COLOURS: Record<string, string> = {
  red: "#e5383b",
  crimson: "#b3123b",
  coral: "#ff7f5c",
  orange: "#ff7a1a",
  amber: "#ffb000",
  yellow: "#ffd21f",
  gold: "#c99a2e",
  lime: "#b8ec2f",
  green: "#2e9e5b",
  forest: "#1f5c43",
  mint: "#6ff0c2",
  teal: "#129490",
  turquoise: "#22c3c3",
  cyan: "#1fc4e8",
  blue: "#3459e8",
  navy: "#14235a",
  indigo: "#3d3bd1",
  purple: "#7a3fd4",
  violet: "#8a5cf0",
  lavender: "#c3b1f5",
  magenta: "#e8359b",
  pink: "#ff6fb0",
  brown: "#7b4a2b",
  black: "#101318",
  white: "#ffffff",
  grey: "#8b95a3",
  gray: "#8b95a3",
  silver: "#c3cad4",
};

const MOODS: { match: RegExp; look: Partial<Look>; say: string }[] = [
  {
    match: /\bneon|cyber|synth ?wave|\barcade|night ?club|\b80s|eighties/i,
    look: { ground: "#140824", ink: "#f6f0ff", accent: "#ff3da5", second: "#2be7ff", voice: "condensed", texture: "lines", movement: "snappy" },
    say: "neon on a dark purple ground, tall capitals",
  },
  {
    match: /blueprint|\btechnical (?:drawing|look|style)|architect\w*|schematic|drafting/i,
    look: { ground: "#1b4aa0", ink: "#eef5ff", accent: "#ffd23f", second: "#7fb2ff", voice: "mono", texture: "grid", movement: "snappy" },
    say: "blueprint blue with white drafting type on a grid",
  },
  {
    match: /pixel|8.?bit|16.?bit|retro game|game ?boy|video ?game/i,
    look: { ground: "#1d2b53", ink: "#fff1e8", accent: "#ffec27", second: "#ff004d", voice: "pixel", texture: "grid", movement: "stepped" },
    say: "pixel type on deep blue, moving in steps",
  },
  {
    match: /\bchalk|blackboard|classroom/i,
    look: { ground: "#22372f", ink: "#f3f7f2", accent: "#ffd166", second: "#8fd3c1", voice: "hand", texture: "grain", movement: "stepped" },
    say: "chalk lettering on a dark green board",
  },
  {
    match: /\bterminal\b|hacker|command line|\bmatrix\b|source code/i,
    look: { ground: "#0b120e", ink: "#d3fadc", accent: "#3ee280", second: "#1c5b38", voice: "mono", texture: "lines", movement: "snappy" },
    say: "green mono type on a dark screen",
  },
  {
    match: /handmade|hand.?drawn|sketch|doodle|scrapbook|crayon/i,
    look: { ground: "#ffffff", ink: "#1c2430", accent: "#ff5a3c", second: "#ffd25e", voice: "hand", texture: "grain", movement: "stepped" },
    say: "hand lettering on white, slightly uneven",
  },
  {
    match: /outer space|\bspace (?:age|theme|look|style)|cosmic|galaxy|starry|night sky/i,
    look: { ground: "#0b1030", ink: "#f2f5ff", accent: "#ffcf5c", second: "#6a5cff", voice: "grotesk", texture: "stars", movement: "soft" },
    say: "a night sky with gold accents",
  },
  {
    match: /newspaper|\beditorial\b|\bmagazine\b|broadsheet/i,
    look: { ground: "#f5f6f7", ink: "#14171c", accent: "#c8102e", second: "#c9d0d9", voice: "serif", texture: "dots", movement: "soft" },
    say: "a printed page, heavy serif headlines and one red",
  },
  {
    match: /vintage|retro|70s|seventies|old school|nostalgi/i,
    look: { ground: "#f3b93f", ink: "#3a1d12", accent: "#c8402f", second: "#2f7a6b", voice: "slab", texture: "grain", movement: "stepped" },
    say: "a sunlit seventies poster with slab type",
  },
  {
    match: /luxur|elegan|fashion|premium|jewel|perfume/i,
    look: { ground: "#121214", ink: "#f7f7f8", accent: "#cba65a", second: "#3a3a40", voice: "serif", texture: "none", movement: "soft" },
    say: "black and gold, slow and quiet",
  },
  {
    match: /comic|cartoon|pop art|manga|superhero/i,
    look: { ground: "#ffffff", ink: "#111318", accent: "#f0382e", second: "#ffd60a", voice: "condensed", texture: "dots", movement: "stepped" },
    say: "comic panels, red and yellow with printed dots",
  },
  {
    match: /pastel|\bsoft\b|kawaii|\bcute|dreamy|\bgentle|bubbl/i,
    look: { ground: "#ffe4ee", ink: "#4b3a5e", accent: "#7fb6ff", second: "#b8f0cb", voice: "round", texture: "none", movement: "soft" },
    say: "soft pastels and round letters",
  },
  {
    match: /water ?colou?r|\bpaint(?:ed|ing|erly)?\b|gouache|brush ?strokes?/i,
    look: { ground: "#fbfdff", ink: "#26374a", accent: "#e0755a", second: "#7cc4bd", voice: "hand", texture: "grain", movement: "soft" },
    say: "painted colour on white paper with brush lettering",
  },
  {
    match: /\b(?:nature|forest|organic|eco|gardens?|botanic\w*|farms?|plants?|leafy)\b/i,
    look: { ground: "#e3f1dc", ink: "#1d3a2b", accent: "#3f9445", second: "#f2b047", voice: "serif", texture: "grain", movement: "soft" },
    say: "leaf greens with a warm serif",
  },
  {
    match: /\b(?:ocean|under ?water|deep sea|nautical|surf|beach)\b/i,
    look: { ground: "#0c3f63", ink: "#eef9ff", accent: "#ffb35c", second: "#35a7c9", voice: "grotesk", texture: "lines", movement: "soft" },
    say: "deep sea blue with one warm accent",
  },
  {
    match: /brutalis|\bbold\b|\bloud\b|\bpunk\b|protest/i,
    look: { ground: "#ffe500", ink: "#0d0d0d", accent: "#ff2e12", second: "#0d0d0d", voice: "condensed", texture: "none", movement: "snappy" },
    say: "loud yellow, black capitals and hard cuts",
  },
  {
    match: /minimal|\bclean\b|\bsimple\b|\bswiss\b|\bquiet\b|white space/i,
    look: { ground: "#ffffff", ink: "#111318", accent: "#3459e8", second: "#dfe6ef", voice: "grotesk", texture: "none", movement: "snappy" },
    say: "plain white, tight sans and a lot of room",
  },
];

const VOICES: [RegExp, Look["voice"]][] = [
  [/hand.?writ|handwrit|marker|script|brush letter/i, "hand"],
  [/\bserif\b(?!.*sans)|didone/i, "serif"],
  [/slab/i, "slab"],
  [/mono(?:space)?\b|typewriter/i, "mono"],
  [/condensed|tall (?:type|letters)|poster type/i, "condensed"],
  [/round(?:ed)? (?:type|letters|font)|bubble letters/i, "round"],
  [/pixel (?:type|font)/i, "pixel"],
  [/sans|grotesk|helvetica/i, "grotesk"],
];

export function luminance(hex: string): number {
  const channel = (at: number) => {
    const v = parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const saturation = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const high = Math.max(r, g, b);
  return high ? (high - Math.min(r, g, b)) / high : 0;
};

export function coloursIn(text: string): string[] {
  const hex = text.match(/#[0-9a-f]{6}\b/gi) ?? [];
  const named = [...text.toLowerCase().matchAll(/\b[a-z]+\b/g)].flatMap(([word]) => (COLOURS[word] ? [COLOURS[word]] : []));
  return [...new Set([...hex.map((h) => h.toLowerCase()), ...named])];
}

export interface LookResult {
  look: Look;
  /** One plain clause describing it. */
  say: string;
  /** False when nothing in the words or references said how it should look. */
  found: boolean;
}

export function readLook(words: string, palette: string[] = [], brand?: string): LookResult {
  const mood = MOODS.find((m) => m.match.test(words));
  let look: Look = { ...DEFAULT_LOOK, ...mood?.look };
  let say = mood?.say ?? "";
  if (!mood && brand) look.accent = brand;

  if (palette.length >= 2) {
    const byLight = [...palette].sort((a, b) => luminance(b) - luminance(a));
    const ground = palette[0];
    const ink = [...byLight].sort((a, b) => contrast(b, ground) - contrast(a, ground))[0];
    const vivid = [...palette].filter((c) => c !== ground).sort((a, b) => saturation(b) - saturation(a));
    look = { ...look, ground, ink, accent: vivid[0] ?? look.accent, second: vivid[1] ?? look.second };
    say = say ? `${say}, in the colours of your reference` : "the colours of your reference";
  }

  const named = coloursIn(words);
  if (named.length) {
    const back = words.toLowerCase().match(/(?:on|background|ground|over)\s+(?:an?\s+|is\s+|in\s+)?(?:dark\s+|light\s+|deep\s+)?([a-z]+)/)?.[1];
    const ground = back && COLOURS[back];
    if (ground) look.ground = ground;
    const rest = named.filter((c) => c !== ground);
    if (rest[0]) look.accent = rest[0];
    if (rest[1]) look.second = rest[1];
    say = say || "the colours you asked for";
  }
  if (!mood && /\bdark\b(?!\s+(?:mode|theme))/i.test(words)) {
    look = { ...look, ground: named.length ? look.ground : "#12161d", ink: "#f3f6fa" };
    say = say || "light type on a dark ground";
  }
  const voice = VOICES.find(([match]) => match.test(words))?.[1];
  if (voice) look.voice = voice;
  if (/\b(calm|slow|gentle|smooth|float)/i.test(words)) look.movement = "soft";
  if (/stop.?motion|stepped|choppy|jerky/i.test(words)) look.movement = "stepped";
  if (/snappy|fast|punchy|hard cut/i.test(words)) look.movement = "snappy";
  if (/grain|gritty|texture/i.test(words)) look.texture = "grain";

  look = readable(look);
  return { look, say: say || "clean type on a light ground", found: Boolean(mood || palette.length >= 2 || named.length || voice) };
}

/** Words must stay readable on the ground, whatever was asked for. */
export function readable(look: Look): Look {
  const next = { ...look };
  if (contrast(next.ink, next.ground) < 4.5) {
    next.ink = contrast("#111822", next.ground) > contrast("#ffffff", next.ground) ? "#111822" : "#ffffff";
  }
  if (contrast(next.accent, next.ground) < 1.7) {
    next.accent = contrast(next.second, next.ground) >= 1.7 ? next.second : next.ink;
  }
  return next;
}

const VOICE_WORDS: Record<Look["voice"], string> = {
  grotesk: "Tight sans",
  mono: "Mono",
  serif: "Heavy serif",
  slab: "Slab",
  condensed: "Tall condensed capitals",
  round: "Fat round letters",
  hand: "Hand lettering",
  pixel: "Pixel letters",
};
const MOVEMENT_WORDS: Record<Look["movement"], string> = {
  snappy: "Fast in, hard stop",
  soft: "Slow and smooth",
  stepped: "Twelve drawings a second",
};

/** The style notes saved as direction.md. */
export function lookNotes(result: LookResult, said: string[]): string {
  const { look } = result;
  const lines = [
    "# My own style",
    `- Ground ${look.ground}, words ${look.ink}, accents ${look.accent} and ${look.second}.`,
    `- ${VOICE_WORDS[look.voice]}.`,
    `- ${MOVEMENT_WORDS[look.movement]}.`,
  ];
  for (const note of said) if (note.trim()) lines.push(`- You said: ${note.trim()}`);
  return lines.join("\n");
}
