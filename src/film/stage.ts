import type { TypeVoice } from "./types";

/** Everything a style needs to draw one moment. `u` is 1% of the short side. */
export interface Stage {
  c: CanvasRenderingContext2D;
  w: number;
  h: number;
  u: number;
  portrait: boolean;
  /** Seconds into the shot. */
  t: number;
  length: number;
  beat: number;
  /** Seconds into the film, for things that never restart. */
  clock: number;
  seed: number;
  accent?: string;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Picture = HTMLImageElement | HTMLCanvasElement;

export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

export const ease = {
  out: (p: number) => 1 - (1 - p) ** 3,
  hard: (p: number) => (p >= 1 ? 1 : 1 - 2 ** (-11 * p)),
  inOut: (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  // Exactly 0 at the start: rounding would otherwise give a tiny negative size, which canvas refuses.
  back: (p: number) => (p <= 0 ? 0 : Math.max(0, 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2)),
  drop: (p: number) => (p >= 1 ? 1 : 1 - Math.exp(-5.4 * p) * Math.cos(p * 11)),
};

/** Repeatable randomness, so a frame always draws the same way. */
export function noise(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
export const jitter = (seed: number) => noise(seed) * 2 - 1;

interface VoiceFont {
  family: string;
  weight: number;
  file?: string;
  /** Evens out how big each face looks at the same size. */
  scale: number;
  leading: number;
  upper: boolean;
}

export const VOICES: Record<TypeVoice, VoiceFont> = {
  grotesk: { family: "Geist", weight: 800, scale: 1, leading: 1.02, upper: false },
  mono: { family: "Geist Mono", weight: 700, scale: 0.8, leading: 1.12, upper: false },
  serif: { family: "Film Serif", weight: 900, file: "serif", scale: 1, leading: 1.02, upper: false },
  slab: { family: "Film Slab", weight: 400, file: "slab", scale: 0.84, leading: 1.14, upper: false },
  condensed: { family: "Film Condensed", weight: 400, file: "condensed", scale: 1.3, leading: 1.14, upper: true },
  round: { family: "Film Round", weight: 400, file: "round", scale: 0.96, leading: 1.08, upper: false },
  hand: { family: "Film Hand", weight: 400, file: "hand", scale: 1.32, leading: 0.94, upper: false },
  pixel: { family: "Pixelify Sans", weight: 500, scale: 1.02, leading: 1, upper: false },
};

export const fontOf = (voice: TypeVoice, size: number) =>
  `${VOICES[voice].weight} ${size}px "${VOICES[voice].family}"`;

export interface Word {
  text: string;
  x: number;
  y: number;
  w: number;
  index: number;
  line: number;
}

export interface TextBlock {
  size: number;
  words: Word[];
  w: number;
  h: number;
  lines: number;
}

function wrap(widths: number[], space: number, limit: number): number[][] {
  const lines: number[][] = [[]];
  let used = 0;
  widths.forEach((width, i) => {
    const line = lines[lines.length - 1];
    if (line.length && used + space + width > limit) {
      lines.push([i]);
      used = width;
    } else {
      used += (line.length ? space : 0) + width;
      line.push(i);
    }
  });
  return lines;
}

const blocks = new Map<string, TextBlock>();

/** The largest size at which the text fits the box, with evenly long lines. Baselines are relative to the top. */
export function fitText(
  c: CanvasRenderingContext2D,
  voice: TypeVoice,
  raw: string,
  box: { w: number; h: number },
  max: number,
  maxLines = 5,
): TextBlock {
  const face = VOICES[voice];
  const text = face.upper ? raw.toUpperCase() : raw;
  const key = [voice, text, box.w | 0, box.h | 0, max | 0, maxLines].join("|");
  const known = blocks.get(key);
  if (known) return known;

  const tokens = text.split(/\s+/).filter(Boolean);
  c.save();
  let size = max * face.scale;
  let result: TextBlock = { size, words: [], w: 0, h: 0, lines: 0 };
  for (let attempt = 0; attempt < 48 && tokens.length; attempt++, size *= 0.94) {
    c.font = fontOf(voice, size);
    const space = c.measureText(" ").width;
    const widths = tokens.map((token) => c.measureText(token).width);
    const widest = Math.max(...widths);
    let lines = wrap(widths, space, box.w);
    const fits = widest <= box.w && lines.length <= maxLines && lines.length * size * face.leading <= box.h;
    if (!fits && attempt < 47) continue;

    let low = widest;
    let high = Math.max(box.w, widest);
    for (let i = 0; i < 10; i++) {
      const middle = (low + high) / 2;
      if (wrap(widths, space, middle).length <= lines.length) high = middle;
      else low = middle;
    }
    lines = wrap(widths, space, high);

    const words: Word[] = [];
    let widestLine = 0;
    lines.forEach((line, row) => {
      let x = 0;
      for (const i of line) {
        words.push({ text: tokens[i], x, y: size * (0.8 + row * face.leading), w: widths[i], index: i, line: row });
        x += widths[i] + space;
      }
      widestLine = Math.max(widestLine, x - space);
    });
    result = { size, words, w: widestLine, h: size * (face.leading * (lines.length - 1) + 1), lines: lines.length };
    break;
  }
  c.restore();
  if (blocks.size > 800) blocks.clear();
  blocks.set(key, result);
  return result;
}
