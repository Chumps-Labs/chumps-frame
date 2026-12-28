import type { Look } from "@/mascot/looks";
import { HOUSE_STYLES } from "@/presets/styles";
import { kitFor, type Kit } from "./kits";
import { drawProp } from "./props";
import { clamp, ease, fitText, fontOf, lerp, VOICES, type Box, type Picture, type Stage } from "./stage";
import { CHANGE, locate, shotSeconds } from "./timing";
import type { Shot, Storyboard } from "./types";

export interface FilmAssets {
  pictures: Map<string, Picture>;
}

export const spriteId = (style: Look, shut = false) => `mascot:${style}${shut ? ":shut" : ""}`;

/** The word that gets the accent: the product's name if it is there, otherwise the last word. */
function strongWord(board: Storyboard, words: string[]): number {
  const name = board.name.toLowerCase().split(/\s+/)[0];
  const plain = words.map((word) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
  const at = name ? plain.indexOf(name.replace(/[^\p{L}\p{N}]/gu, "")) : -1;
  return at >= 0 ? at : words.length - 1;
}

interface TextOptions {
  max: number;
  lines?: number;
  place?: "top" | "middle" | "bottom";
  /** When the first word arrives, in seconds. */
  from?: number;
  /** How long all words may take to arrive. */
  within?: number;
  strong?: boolean;
}

/** Sets text in a box, one word after another. Returns where it ended up and when it is complete. */
function setText(s: Stage, kit: Kit, board: Storyboard, text: string, box: Box, options: TextOptions) {
  const { c } = s;
  const block = fitText(c, kit.voice, text, box, options.max, options.lines);
  const free = box.h - block.h;
  const top = box.y + (options.place === "top" ? 0 : options.place === "bottom" ? free : free / 2);
  const from = options.from ?? 0.14;
  const step = Math.min(s.beat / 2, (options.within ?? s.length * 0.4) / Math.max(1, block.words.length));
  const strong = options.strong === false ? -1 : strongWord(board, block.words.map((word) => word.text));
  c.font = fontOf(kit.voice, block.size);
  c.textBaseline = "alphabetic";
  c.textAlign = "left";
  for (const word of block.words) {
    const p = clamp((s.t - from - word.index * step) / 0.36);
    if (p <= 0) continue;
    c.font = fontOf(kit.voice, block.size);
    kit.word(s, {
      text: word.text,
      x: box.x + word.x,
      y: top + word.y,
      w: word.w,
      size: block.size,
      p,
      index: word.index,
      strong: word.index === strong,
    });
  }
  return { top, bottom: top + block.h, done: from + block.words.length * step, width: block.w };
}

/** A small supporting line under the main one. */
function setNote(s: Stage, kit: Kit, text: string, x: number, y: number, width: number, from: number) {
  const { c, u } = s;
  const p = clamp((s.t - from) / 0.3);
  if (p <= 0 || !text) return;
  const voice = VOICES[kit.voice].family.startsWith("Geist") ? kit.voice : "grotesk";
  const block = fitText(c, voice, text, { w: width, h: 16 * u }, 5.4 * u, 3);
  c.save();
  c.font = fontOf(voice, block.size).replace(/^\d+/, "600");
  c.fillStyle = kit.text;
  c.globalAlpha = ease.out(p) * 0.92;
  c.textBaseline = "alphabetic";
  for (const word of block.words) c.fillText(word.text, x + word.x, y + word.y + (1 - ease.out(p)) * 2 * u);
  c.restore();
}

function title(s: Stage, kit: Kit, board: Storyboard, shot: Shot) {
  const { w, h, u, portrait } = s;
  const m = 10 * u;
  const prop = shot.prop;
  const noteRoom = shot.note ? 13 * u : 0;
  const box: Box = portrait
    ? { x: m, y: prop ? h * 0.5 : h * 0.16, w: w - 2 * m, h: (prop ? h * 0.38 : h * 0.66) - noteRoom }
    : { x: m, y: h * 0.14, w: prop ? w * 0.53 : w - 2 * m, h: h * 0.72 - noteRoom };
  if (prop) {
    if (portrait) drawProp(s, kit, prop, w * 0.5, h * 0.29, 25 * u);
    else drawProp(s, kit, prop, w * 0.795, h * 0.48, 26 * u);
  }
  const place = prop ? (portrait ? "top" : "middle") : (["middle", "bottom", "middle"] as const)[Math.floor(s.seed) % 3];
  const set = setText(s, kit, board, shot.text, box, { max: (portrait ? 18 : prop ? 17 : 25) * u, place });
  if (shot.note) setNote(s, kit, shot.note, box.x, set.bottom + 4 * u, box.w, set.done);
}

function points(s: Stage, kit: Kit, board: Storyboard, shot: Shot) {
  const { c, w, h, u, portrait } = s;
  const m = 10 * u;
  const list = shot.points ?? [];
  let top = portrait ? h * 0.17 : h * 0.15;
  if (shot.text) {
    const head = setText(s, kit, board, shot.text, { x: m, y: top, w: w - 2 * m, h: 17 * u }, {
      max: 8.5 * u,
      lines: 2,
      place: "top",
      strong: false,
      within: 0.4,
    });
    top = head.bottom + 7 * u;
  }
  const room = (portrait ? h * 0.8 : h * 0.88) - top;
  const row = Math.min(room / Math.max(1, list.length), 24 * u);
  const mark = Math.min(row * 0.28, 4.6 * u);
  const width = w - 2 * m - mark * 3.6;
  const size = Math.min(
    ...list.map((item) => fitText(c, kit.voice, item, { w: width, h: row * 0.86 }, Math.min(15 * u, row * 0.72), 2).size),
  );
  const pace = Math.min(s.beat, (s.length * 0.6) / Math.max(1, list.length));
  list.forEach((item, i) => {
    const from = (shot.text ? 0.4 : 0.14) + i * pace;
    const p = clamp((s.t - from) / 0.34);
    if (p <= 0) return;
    const y = top + row * (i + 0.5);
    c.save();
    c.translate(m + mark, y);
    c.scale(ease.back(p) * mark, ease.back(p) * mark);
    const dot = new Path2D();
    dot.roundRect(-0.8, -0.8, 1.6, 1.6, 0.36);
    kit.piece(s, dot, i % 2 ? "second" : "main", mark);
    c.restore();
    setText(s, kit, board, item, { x: m + mark * 3.6, y: y - row * 0.45, w: width, h: row * 0.9 }, {
      max: size / VOICES[kit.voice].scale,
      lines: 2,
      from,
      within: 0.25,
      strong: false,
    });
  });
}

const naturalSize = (image: Picture) =>
  image instanceof HTMLImageElement ? [image.naturalWidth, image.naturalHeight] : [image.width, image.height];

function screen(s: Stage, kit: Kit, board: Storyboard, shot: Shot, assets: FilmAssets) {
  const image = shot.screen ? assets.pictures.get(shot.screen) : undefined;
  if (!image) return title(s, kit, board, { ...shot, prop: shot.prop ?? "photo" });
  const { w, h, u, portrait } = s;
  const m = 10 * u;
  const [iw, ih] = naturalSize(image);
  const wide = iw / Math.max(1, ih) > 1.1;
  const text = shot.text.trim();
  const area: Box = portrait
    ? { x: m, y: h * 0.12, w: w - 2 * m, h: text ? h * 0.52 : h * 0.74 }
    : !text
      ? { x: w * 0.12, y: h * 0.1, w: w * 0.76, h: h * 0.78 }
      : { x: wide ? w * 0.43 : w * 0.56, y: h * 0.12, w: wide ? w * 0.51 : w * 0.36, h: h * 0.74 };
  const push = 1 + 0.035 * (s.t / Math.max(s.length, 0.1));
  const scale = Math.min(area.w / iw, area.h / ih) * push;
  const box: Box = {
    x: area.x + (area.w - iw * scale) / 2,
    y: area.y + (area.h - ih * scale) / 2,
    w: iw * scale,
    h: ih * scale,
  };
  const p = clamp((s.t - 0.1) / 0.5);
  if (p > 0) kit.picture(s, image, box, p);
  if (!text) return;
  const words: Box = portrait
    ? { x: m, y: h * 0.69, w: w - 2 * m, h: h * 0.19 }
    : { x: m, y: h * 0.16, w: wide ? w * 0.32 : w * 0.42, h: h * 0.66 };
  setText(s, kit, board, text, words, { max: (portrait ? 13 : wide ? 13 : 15) * u, from: 0.35 });
}

function end(s: Stage, kit: Kit, board: Storyboard, shot: Shot) {
  const { c, w, h, u, portrait } = s;
  const m = 10 * u;
  const box: Box = { x: m, y: h * (portrait ? 0.3 : 0.2), w: w - 2 * m, h: h * (portrait ? 0.3 : 0.46) };
  const set = setText(s, kit, board, shot.text, box, { max: (portrait ? 24 : 34) * u, lines: 3, place: "bottom", within: 0.5 });
  const grow = ease.out(clamp((s.t - set.done) / 0.4));
  if (grow > 0) {
    c.save();
    c.translate(m, set.bottom + 6.5 * u);
    c.scale(u, u);
    const line = new Path2D();
    line.roundRect(0, 0, Math.max(0.1, 30 * grow), 2, 0.7);
    kit.piece(s, line, "main", u);
    c.restore();
  }
  if (shot.note) setNote(s, kit, shot.note, m, set.bottom + 13 * u, box.w, set.done + 0.15);
}

/** The creature hops on the beat and blinks once in a while. */
function creature(s: Stage, assets: FilmAssets, style: Look, x: number, floor: number, size: number, arrive = 1) {
  const { c, t, beat } = s;
  const shut = t % (beat * 3) > beat * 2.7;
  const image = assets.pictures.get(spriteId(style, shut)) ?? assets.pictures.get(spriteId(style));
  if (!image) return;
  const phase = (t / beat) % 1;
  const air = Math.sin(Math.PI * phase);
  const land = Math.exp(-phase * 9);
  c.save();
  c.fillStyle = "rgba(10, 14, 30, 0.22)";
  c.beginPath();
  c.ellipse(x, floor, Math.max(0, size * 0.36 * (1 - air * 0.18) * arrive), size * 0.035, 0, 0, 7);
  c.fill();
  c.translate(x, floor - air * size * 0.07 + (1 - arrive) * size * 0.5);
  c.scale((1 + land * 0.07 - air * 0.02) * arrive, (1 - land * 0.1 + air * 0.035) * arrive);
  c.drawImage(image, -size / 2, -size * 0.93, size, size);
  c.restore();
}

function mascot(s: Stage, kit: Kit, board: Storyboard, shot: Shot, assets: FilmAssets) {
  const { w, h, u, portrait } = s;
  const m = 10 * u;
  const arrive = ease.back(clamp((s.t - 0.05) / 0.4));
  const style = shot.style ?? "fur";
  if (portrait) {
    creature(s, assets, style, w * 0.5, h * 0.56, 84 * u, arrive);
    setText(s, kit, board, shot.text, { x: m, y: h * 0.62, w: w - 2 * m, h: h * 0.26 }, { max: 21 * u, place: "top" });
  } else {
    creature(s, assets, style, w * 0.74, h * 0.88, 78 * u, arrive);
    setText(s, kit, board, shot.text, { x: m, y: h * 0.14, w: w * 0.44, h: h * 0.72 }, { max: 24 * u });
  }
}

/** Six slices, one creature: every strip of the frame is a different material. */
function split(s: Stage, board: Storyboard, shot: Shot, assets: FilmAssets) {
  const { c, w, h, u, portrait } = s;
  const letters = [...shot.text.toUpperCase().padEnd(6)].slice(0, 6);
  const wide = w / 6;
  const size = portrait ? 104 * u : 92 * u;
  HOUSE_STYLES.forEach((style, i) => {
    const kit = kitFor(board, style.id);
    const p = ease.hard(clamp((s.t - i * s.beat * 0.12) / 0.4));
    const offset = (1 - p) * h * (i % 2 ? 1 : -1);
    c.save();
    c.beginPath();
    c.rect(i * wide, offset, wide + 1, h);
    c.clip();
    c.translate(0, offset);
    kit.background({ ...s, seed: i });
    creature(s, assets, style.id, w * 0.5, h * (portrait ? 0.62 : 0.8), size);
    const letter = letters[i].trim();
    if (letter) {
      const block = fitText(c, kit.voice, letter, { w: wide * 0.9, h: h * 0.3 }, 26 * u, 1);
      c.font = fontOf(kit.voice, block.size);
      c.textBaseline = "alphabetic";
      const arrived = clamp((s.t - 0.35 - i * s.beat * 0.25) / 0.34);
      if (arrived > 0) {
        kit.word(s, {
          text: letter,
          x: i * wide + (wide - block.w) / 2,
          y: h * (portrait ? 0.86 : 0.95),
          w: block.w,
          size: block.size,
          p: arrived,
          index: i,
          strong: false,
        });
      }
    }
    c.restore();
  });
}

function drawShot(s: Stage, kit: Kit, board: Storyboard, shot: Shot, assets: FilmAssets) {
  s.c.save();
  if (shot.kind === "split") {
    split(s, board, shot, assets);
  } else {
    kit.background(s);
    if (shot.kind === "points" && shot.points?.length) points(s, kit, board, shot);
    else if (shot.kind === "screen") screen(s, kit, board, shot, assets);
    else if (shot.kind === "end") end(s, kit, board, shot);
    else if (shot.kind === "mascot") mascot(s, kit, board, shot, assets);
    else title(s, kit, board, shot);
  }
  s.c.restore();
}

/** For previews and thumbnails: a frame that cannot be drawn is left blank and never takes the page down. */
export function paintFilm(...args: Parameters<typeof drawFilm>) {
  try {
    drawFilm(...args);
  } catch (error) {
    console.error("A frame could not be drawn.", error);
  }
}

/** Draw the film as it looks at `time` seconds. The same function drives previews, thumbnails and exports. */
export function drawFilm(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  board: Storyboard,
  time: number,
  assets: FilmAssets,
) {
  const at = locate(board, time);
  const shot = board.shots[at.index];
  if (!shot) {
    c.fillStyle = "#e9f1fb";
    c.fillRect(0, 0, w, h);
    return;
  }
  const beat = 60 / board.bpm;
  const stage = (index: number, t: number): [Stage, Kit] => {
    const target = board.shots[index];
    const kit = kitFor(board, target.style ?? board.style);
    const step = (v: number) => (kit.fps ? Math.floor(v * kit.fps + 1e-6) / kit.fps : v);
    return [
      {
        c,
        w,
        h,
        u: Math.min(w, h) / 100,
        portrait: h > w,
        t: step(t),
        length: shotSeconds(board, target),
        beat,
        clock: step(time),
        seed: index,
        accent: board.accent,
      },
      kit,
    ];
  };

  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = "source-over";
  const [now, kit] = stage(at.index, at.local);
  const change = Math.min(CHANGE, at.length * 0.35);
  if (at.index > 0 && at.local < change) {
    const [before, last] = stage(at.index - 1, shotSeconds(board, board.shots[at.index - 1]));
    drawShot(before, last, board, board.shots[at.index - 1], assets);
    const p = clamp(lerp(0, 1, now.t / change));
    c.save();
    c.clip(kit.reveal(now, p));
    drawShot(now, kit, board, shot, assets);
    c.restore();
    if (kit.seam && p > 0 && shot.kind !== "split") {
      c.save();
      kit.seam(now, p);
      c.restore();
    }
    return;
  }
  drawShot(now, kit, board, shot, assets);
}
