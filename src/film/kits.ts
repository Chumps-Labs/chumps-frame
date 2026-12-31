import { houseStyleFor, type HouseStyleId } from "@/presets/styles";
import { clamp, ease, jitter, lerp, noise, type Box, type Picture, type Stage } from "./stage";
import type { Look, Storyboard, TypeVoice } from "./types";

/** A style kit knows how its world draws a page, a word, a shape, a picture and a change of shot. */

export type Role = "main" | "second" | "paper" | "ink";

export interface WordArt {
  text: string;
  x: number;
  y: number;
  w: number;
  size: number;
  /** 0 to 1, how far the word has arrived. */
  p: number;
  index: number;
  strong: boolean;
}

export interface Kit {
  voice: TypeVoice;
  /** 0 is smooth. Anything else is that many drawings a second. */
  fps: number;
  colours: Record<Role, string>;
  text: string;
  strong: string;
  background(s: Stage): void;
  word(s: Stage, art: WordArt): void;
  /** Draws one shape. The canvas is already scaled, and `unit` is how many pixels one unit is. */
  piece(s: Stage, path: Path2D, role: Role, unit: number): void;
  picture(s: Stage, image: Picture, box: Box, p: number): void;
  /** The part of the frame the new shot covers. */
  reveal(s: Stage, p: number): Path2D;
  seam?(s: Stage, p: number): void;
}

const plates = new Map<string, HTMLCanvasElement>();

/** Draw something expensive once per size and keep it. */
function plate(key: string, s: Stage, paint: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const id = `${key}:${s.w}x${s.h}`;
  const known = plates.get(id);
  if (known) return known;
  if (plates.size > 40) plates.clear();
  const canvas = document.createElement("canvas");
  canvas.width = s.w;
  canvas.height = s.h;
  const c = canvas.getContext("2d");
  if (c) paint(c);
  plates.set(id, canvas);
  return canvas;
}

const tint = (s: Stage, kit: Kit, role: Role) => (role === "main" && s.accent ? s.accent : kit.colours[role]);

function rounded(x: number, y: number, w: number, h: number, r: number): Path2D {
  const path = new Path2D();
  path.roundRect(x, y, w, h, r);
  return path;
}

function around(c: CanvasRenderingContext2D, x: number, y: number, draw: () => void) {
  c.save();
  c.translate(x, y);
  draw();
  c.restore();
}

/* Draw it ------------------------------------------------------------------ */

const penEdge = (s: Stage, p: number): [number, number][] => {
  const tick = Math.floor(s.clock * 8);
  const x = lerp(-10 * s.u, s.w + 10 * s.u, ease.inOut(p));
  return Array.from({ length: 15 }, (_, i) => {
    const y = (i / 14) * (s.h + 4 * s.u) - 2 * s.u;
    return [x + jitter(i * 3.7 + tick) * 0.9 * s.u + Math.sin(i * 0.9) * 2.6 * s.u, y];
  });
};

const draw: Kit = {
  voice: "hand",
  fps: 0,
  colours: { main: "#3459e8", second: "#ffb547", paper: "#ffffff", ink: "#16202c" },
  text: "#16202c",
  strong: "#3459e8",
  background(s) {
    s.c.drawImage(
      plate("draw", s, (c) => {
        c.fillStyle = "#fbfdff";
        c.fillRect(0, 0, s.w, s.h);
        c.strokeStyle = "#d9e5f5";
        c.lineWidth = Math.max(1, s.u * 0.16);
        for (let x = 6 * s.u; x < s.w; x += 8 * s.u) {
          c.beginPath();
          c.moveTo(x, 0);
          c.lineTo(x, s.h);
          c.stroke();
        }
        for (let y = 6 * s.u; y < s.h; y += 8 * s.u) {
          c.beginPath();
          c.moveTo(0, y);
          c.lineTo(s.w, y);
          c.stroke();
        }
      }),
      0,
      0,
    );
  },
  word(s, a) {
    const { c, u } = s;
    const tick = Math.floor(s.clock * 8);
    c.save();
    c.beginPath();
    c.rect(a.x - 2 * u, a.y - a.size * 1.1, (a.w + 5 * u) * ease.out(a.p), a.size * 1.7);
    c.clip();
    c.translate(a.x + jitter(tick + a.index) * 0.14 * u, a.y + jitter(tick * 1.7 + a.index) * 0.14 * u);
    c.rotate(jitter(a.index * 7.7 + s.seed) * 0.012 + jitter(tick + a.index * 5) * 0.003);
    c.fillStyle = a.strong ? (s.accent ?? this.strong) : this.text;
    c.fillText(a.text, 0, 0);
    if (a.strong && a.p > 0.4) {
      c.strokeStyle = this.colours.ink;
      c.lineWidth = 0.7 * u;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(0, a.size * 0.2);
      c.quadraticCurveTo(a.w * 0.5, a.size * 0.12 + jitter(tick) * 0.3 * u, a.w, a.size * 0.17);
      c.stroke();
    }
    c.restore();
  },
  piece(s, path, role, unit) {
    const { c } = s;
    const tick = Math.floor(s.clock * 8);
    const wobble = (n: number) => jitter(tick * 1.31 + n) * 0.012;
    if (role === "ink") {
      c.fillStyle = this.colours.ink;
      c.fill(path);
      return;
    }
    c.fillStyle = "#ffffff";
    c.fill(path);
    if (role !== "paper") {
      around(c, 0.05, 0.05, () => {
        c.fillStyle = tint(s, this, role);
        c.fill(path);
      });
    }
    c.strokeStyle = this.colours.ink;
    c.lineJoin = c.lineCap = "round";
    c.lineWidth = (0.85 * s.u) / unit;
    around(c, wobble(1), wobble(2), () => c.stroke(path));
    c.lineWidth = (0.4 * s.u) / unit;
    around(c, wobble(3) * 2, wobble(4) * 2, () => c.stroke(path));
  },
  picture(s, image, box, p) {
    const { c, u } = s;
    const tick = Math.floor(s.clock * 8);
    c.save();
    c.beginPath();
    c.rect(box.x - 3 * u, box.y - 3 * u, (box.w + 6 * u) * ease.out(p), box.h + 6 * u);
    c.clip();
    c.fillStyle = s.accent ?? this.colours.main;
    c.fillRect(box.x + 1.6 * u, box.y + 1.6 * u, box.w, box.h);
    c.drawImage(image, box.x, box.y, box.w, box.h);
    c.strokeStyle = this.colours.ink;
    c.lineJoin = "round";
    for (const [k, width] of [
      [0, 0.9],
      [1, 0.4],
    ]) {
      c.lineWidth = width * u;
      c.strokeRect(box.x + jitter(tick + k) * 0.25 * u, box.y + jitter(tick + k + 5) * 0.25 * u, box.w, box.h);
    }
    c.restore();
  },
  reveal(s, p) {
    const path = new Path2D();
    path.moveTo(-20 * s.u, -s.u);
    for (const [x, y] of penEdge(s, p)) path.lineTo(x, y);
    path.lineTo(-20 * s.u, s.h + s.u);
    path.closePath();
    return path;
  },
  seam(s, p) {
    const { c, u } = s;
    c.strokeStyle = this.colours.ink;
    c.lineWidth = 1.3 * u;
    c.lineJoin = c.lineCap = "round";
    c.beginPath();
    penEdge(s, p).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  },
};

/* Sew it -------------------------------------------------------------------- */

const seamX = (s: Stage, p: number, y: number) =>
  lerp(-6 * s.u, s.w + 6 * s.u, ease.inOut(p)) + Math.sin((y / s.h) * 5 + 1) * 1.6 * s.u;

const sew: Kit = {
  voice: "slab",
  fps: 0,
  colours: { main: "#ff7b3d", second: "#ffd25e", paper: "#f7fbf8", ink: "#143528" },
  text: "#f7fbf8",
  strong: "#ffd25e",
  background(s) {
    s.c.drawImage(
      plate("sew", s, (c) => {
        const { w, h, u } = s;
        c.fillStyle = "#1f5c43";
        c.fillRect(0, 0, w, h);
        c.lineWidth = 0.42 * u;
        for (let x = -h; x < w; x += 1.15 * u) {
          c.strokeStyle = noise(x) > 0.5 ? "#266a4e" : "#1b523b";
          c.beginPath();
          c.moveTo(x, h);
          c.lineTo(x + h, 0);
          c.stroke();
        }
        c.strokeStyle = "#a9d3bd";
        c.lineCap = "round";
        c.lineWidth = 0.55 * u;
        c.setLineDash([2.2 * u, 1.7 * u]);
        c.stroke(rounded(4 * u, 4 * u, w - 8 * u, h - 8 * u, 4 * u));
      }),
      0,
      0,
    );
  },
  word(s, a) {
    const { c, u } = s;
    const filled = clamp((a.p - 0.45) / 0.55);
    const pop = filled > 0 ? 1 + (1 - ease.back(filled)) * 0.08 : 1;
    c.save();
    c.translate(a.x + a.w / 2, a.y - a.size * 0.35);
    c.scale(pop, pop);
    c.translate(-a.w / 2, a.size * 0.35);
    c.lineJoin = c.lineCap = "round";
    if (filled > 0) {
      c.fillStyle = c.strokeStyle = "#123a2a";
      c.lineWidth = 1.5 * u;
      around(c, 0.7 * u, 0.9 * u, () => {
        c.strokeText(a.text, 0, 0);
        c.fillText(a.text, 0, 0);
      });
      c.fillStyle = c.strokeStyle = a.strong ? (s.accent ?? this.strong) : this.text;
      c.strokeText(a.text, 0, 0);
      c.fillText(a.text, 0, 0);
    }
    // Quiet once the letter is filled, so small text stays easy to read.
    c.strokeStyle = filled > 0 ? (a.strong ? "#c99a2c" : "#a5cbb6") : "#f7fbf8";
    c.lineWidth = (filled > 0 ? 0.2 : 0.4) * u;
    c.setLineDash([1.25 * u, 0.95 * u]);
    c.globalAlpha = clamp(a.p * 3);
    c.beginPath();
    c.rect(-2 * u, -a.size * 1.1, (a.w + 4 * u) * clamp(a.p * 2), a.size * 1.6);
    c.clip();
    c.strokeText(a.text, 0, 0);
    c.restore();
  },
  piece(s, path, role, unit) {
    const { c, u } = s;
    c.lineJoin = c.lineCap = "round";
    c.lineWidth = (1.6 * u) / unit;
    c.fillStyle = c.strokeStyle = "#123a2a";
    around(c, 0.045, 0.06, () => {
      c.stroke(path);
      c.fill(path);
    });
    c.fillStyle = c.strokeStyle = tint(s, this, role);
    c.stroke(path);
    c.fill(path);
    c.strokeStyle = role === "ink" ? "#6fb394" : "#ffffff";
    if (role === "paper") c.strokeStyle = "#2d7a5a";
    c.lineWidth = (0.36 * u) / unit;
    c.setLineDash([(1.2 * u) / unit, (0.95 * u) / unit]);
    c.stroke(path);
    c.setLineDash([]);
  },
  picture(s, image, box, p) {
    const { c, u } = s;
    const k = ease.back(p);
    c.save();
    c.translate(box.x + box.w / 2, box.y + box.h / 2);
    c.scale(lerp(0.9, 1, k), lerp(0.9, 1, k));
    c.translate(-box.w / 2, -box.h / 2);
    c.globalAlpha = clamp(p * 4);
    c.fillStyle = "#123a2a";
    c.fill(rounded(-2.2 * u, -1.6 * u, box.w + 6 * u, box.h + 5.6 * u, 3 * u));
    c.fillStyle = s.accent ?? this.colours.main;
    c.fill(rounded(-2.8 * u, -2.8 * u, box.w + 5.6 * u, box.h + 5.6 * u, 3 * u));
    c.strokeStyle = "#ffffff";
    c.lineCap = "round";
    c.lineWidth = 0.42 * u;
    c.setLineDash([1.6 * u, 1.2 * u]);
    c.stroke(rounded(-1.5 * u, -1.5 * u, box.w + 3 * u, box.h + 3 * u, 2 * u));
    c.setLineDash([]);
    c.drawImage(image, 0, 0, box.w, box.h);
    c.restore();
  },
  reveal(s, p) {
    const path = new Path2D();
    path.moveTo(-20 * s.u, -s.u);
    for (let i = 0; i <= 20; i++) path.lineTo(seamX(s, p, (i / 20) * s.h), (i / 20) * (s.h + 2 * s.u) - s.u);
    path.lineTo(-20 * s.u, s.h + s.u);
    path.closePath();
    return path;
  },
  seam(s, p) {
    const { c, h, u } = s;
    c.lineCap = "round";
    c.strokeStyle = "#ffffff";
    c.lineWidth = 0.8 * u;
    c.setLineDash([2.6 * u, 2 * u]);
    c.beginPath();
    for (let i = 0; i <= 20; i++) c.lineTo(seamX(s, p, (i / 20) * h) - 1.6 * u, (i / 20) * h);
    c.stroke();
    c.setLineDash([]);
  },
};

/* Print it ------------------------------------------------------------------ */

const print: Kit = {
  voice: "condensed",
  fps: 0,
  colours: { main: "#ff3d8b", second: "#ffd800", paper: "#ffffff", ink: "#2238d6" },
  text: "#2238d6",
  strong: "#2238d6",
  background(s) {
    const { c, w, h, u } = s;
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, w, h);
    const flip = Math.floor(s.seed) % 2 === 0;
    const main = s.accent ?? this.colours.main;
    const sheet = plate(`print${flip}${main}`, s, (d) => {
      d.globalCompositeOperation = "multiply";
      const field = (colour: string, gap: number, turn: number, from: [number, number], reach: number) => {
        d.fillStyle = colour;
        const span = Math.hypot(w, h);
        for (let y = -span; y < span; y += gap) {
          for (let x = -span; x < span; x += gap) {
            const px = w / 2 + x * Math.cos(turn) - y * Math.sin(turn);
            const py = h / 2 + x * Math.sin(turn) + y * Math.cos(turn);
            if (px < -gap || py < -gap || px > w + gap || py > h + gap) continue;
            const r = clamp(1 - Math.hypot(px - from[0] * w, py - from[1] * h) / (reach * span)) * gap * 0.78;
            if (r < 0.4) continue;
            d.beginPath();
            d.arc(px, py, r, 0, 7);
            d.fill();
          }
        }
      };
      field(this.colours.second, 3.4 * u, 0.26, flip ? [1, 1] : [0, 1], 0.62);
      field(main, 3 * u, 0.78, flip ? [1, 0] : [1, 1], 0.42);
    });
    const slip = Math.floor(s.t / (s.beat / 2)) % 2 ? 0.35 * u : 0;
    c.globalCompositeOperation = "multiply";
    c.drawImage(sheet, slip, -slip);
    c.globalCompositeOperation = "source-over";
  },
  word(s, a) {
    const { c, u } = s;
    const k = ease.hard(a.p);
    const off = lerp(4 * u, 0.62 * u, k);
    const scale = lerp(1.4, 1, k);
    c.save();
    c.globalCompositeOperation = "multiply";
    c.translate(a.x + a.w / 2, a.y - a.size * 0.38);
    c.scale(scale, scale);
    c.translate(-a.w / 2, a.size * 0.38);
    if (a.strong) {
      c.fillStyle = this.colours.second;
      c.fillText(a.text, off * 1.7, off * 1.2);
      c.fillStyle = s.accent ?? "#ff2f7e";
      c.fillText(a.text, 0, 0);
    } else {
      c.fillStyle = s.accent ?? this.colours.main;
      c.fillText(a.text, -off, off * 0.6);
      c.fillStyle = this.colours.ink;
      c.fillText(a.text, 0, 0);
    }
    c.restore();
  },
  piece(s, path, role, unit) {
    const { c, u } = s;
    c.save();
    if (role === "paper") {
      c.fillStyle = "#ffffff";
      c.fill(path);
    }
    c.globalCompositeOperation = "multiply";
    const off = (0.8 * u) / unit;
    if (role === "ink") {
      c.fillStyle = this.colours.ink;
      c.fill(path);
    } else if (role === "paper") {
      c.strokeStyle = this.colours.ink;
      c.lineWidth = (1 * u) / unit;
      c.stroke(path);
    } else {
      c.fillStyle = role === "main" ? this.colours.second : this.colours.ink;
      c.globalAlpha = role === "main" ? 1 : 0.25;
      around(c, off * 1.6, off * 1.2, () => c.fill(path));
      c.globalAlpha = 1;
      c.fillStyle = tint(s, this, role);
      c.fill(path);
    }
    c.restore();
  },
  picture(s, image, box, p) {
    const { c, u } = s;
    const k = ease.hard(p);
    const scale = lerp(1.18, 1, k);
    c.save();
    c.translate(box.x + box.w / 2, box.y + box.h / 2);
    c.scale(scale, scale);
    c.translate(-box.w / 2, -box.h / 2);
    c.globalCompositeOperation = "multiply";
    c.fillStyle = this.colours.second;
    c.fillRect(2.4 * u, 2.2 * u, box.w, box.h);
    c.fillStyle = s.accent ?? this.colours.main;
    c.fillRect(-1.8 * u, 1 * u, box.w, box.h);
    c.globalCompositeOperation = "source-over";
    c.drawImage(image, 0, 0, box.w, box.h);
    c.strokeStyle = this.colours.ink;
    c.lineWidth = 0.7 * u;
    c.strokeRect(0, 0, box.w, box.h);
    c.restore();
  },
  reveal({ w, h, u }, p) {
    const path = new Path2D();
    const gap = 11 * u;
    let row = 0;
    for (let y = 0; y < h + gap; y += gap, row++) {
      for (let x = (row % 2) * gap * 0.5; x < w + gap; x += gap) {
        const r = clamp((p * 1.7 - (x / w) * 0.55 - (y / h) * 0.15) / 0.9) * gap * 0.8;
        if (r <= 0) continue;
        path.moveTo(x + r, y);
        path.arc(x, y, r, 0, Math.PI * 2);
      }
    }
    return path;
  },
};

/* Build it ------------------------------------------------------------------ */

const SHADE = "rgba(8, 12, 38, 0.5)";

const build: Kit = {
  voice: "serif",
  fps: 12,
  colours: { main: "#ff8557", second: "#ffc72e", paper: "#ffffff", ink: "#1a2250" },
  text: "#ffffff",
  strong: "#ffc72e",
  background(s) {
    const { c, w, h, u } = s;
    c.fillStyle = "#1a2250";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#dfe6ff";
    for (let i = 0; i < 26; i++) {
      const size = (0.35 + noise(i + 3) * 0.75) * u;
      c.save();
      c.translate(noise(i * 1.7 + 1) * w, noise(i * 2.9 + 4) * h * 0.62);
      c.rotate(noise(i) * 3);
      c.fillRect(-size / 2, -size / 2, size, size);
      c.restore();
    }
    const moonX = w * (s.seed % 2 < 1 ? 0.86 : 0.8);
    const moon = (dx: number, dy: number, r: number, colour: string) => {
      c.fillStyle = colour;
      c.beginPath();
      c.arc(moonX + dx, h * 0.17 + dy, r, 0, 7);
      c.fill();
    };
    moon(0.9 * u, 1.2 * u, 9 * u, SHADE);
    moon(0, 0, 9 * u, "#ffe29a");
    moon(-3 * u, -2 * u, 1.7 * u, "#f3cf78");
    moon(2.6 * u, 2.4 * u, 2.3 * u, "#f3cf78");
    ["#2a3582", "#3a479f", "#4c5bbd"].forEach((colour, layer) => {
      const hill = new Path2D();
      const base = h * (0.8 + layer * 0.075);
      const drift = s.clock * (0.5 + layer * 0.6) * u;
      hill.moveTo(-4 * u, h + 4 * u);
      for (let x = -4 * u; x <= w + 4 * u; x += 3 * u) {
        const at = (x + drift) / (24 * u) + layer * 2.1 + s.seed;
        hill.lineTo(x, base - (Math.sin(at) * 4.2 + Math.sin(at * 2.3) * 1.7) * u);
      }
      hill.lineTo(w + 4 * u, h + 4 * u);
      hill.closePath();
      c.fillStyle = SHADE;
      around(c, 0, -0.9 * u, () => c.fill(hill));
      c.fillStyle = colour;
      c.fill(hill);
    });
  },
  word(s, a) {
    const { c, u } = s;
    const letters = [...a.text];
    let x = a.x;
    letters.forEach((letter, j) => {
      const width = c.measureText(letter).width;
      const p = clamp(a.p * 1.9 - (j / letters.length) * 0.9);
      if (p > 0) {
        const k = ease.back(p);
        c.save();
        c.translate(x + width / 2, a.y - a.size * 0.3 + (1 - k) * 9 * u);
        c.rotate(jitter(j * 3.1 + a.index * 9.7 + s.seed) * 0.045 + (1 - k) * 0.4);
        c.fillStyle = SHADE;
        c.fillText(letter, -width / 2 + 0.75 * u, a.size * 0.3 + 0.95 * u);
        c.fillStyle = a.strong ? (s.accent ?? this.strong) : this.text;
        c.fillText(letter, -width / 2, a.size * 0.3);
        c.restore();
      }
      x += width;
    });
  },
  piece(s, path, role) {
    const { c } = s;
    c.fillStyle = SHADE;
    around(c, 0.055, 0.075, () => c.fill(path));
    c.fillStyle = tint(s, this, role);
    c.fill(path);
  },
  picture(s, image, box, p) {
    const { c, u } = s;
    const k = ease.back(p);
    c.save();
    c.translate(box.x + box.w / 2, box.y + box.h / 2 + (1 - k) * 30 * u);
    c.rotate(jitter(s.seed + 2) * 0.03 + (1 - k) * 0.12);
    c.translate(-box.w / 2, -box.h / 2);
    c.fillStyle = SHADE;
    c.fillRect(-0.6 * u, -0.4 * u, box.w + 4 * u, box.h + 4.4 * u);
    c.fillStyle = "#ffffff";
    c.fillRect(-1.8 * u, -1.8 * u, box.w + 3.6 * u, box.h + 3.6 * u);
    c.drawImage(image, 0, 0, box.w, box.h);
    c.fillStyle = s.accent ?? this.colours.main;
    for (const [x, y, turn] of [
      [0, 0, -0.7],
      [box.w, 0, 0.7],
    ]) {
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      c.fillRect(-5 * u, -1.5 * u, 10 * u, 3 * u);
      c.restore();
    }
    c.restore();
  },
  reveal(s, p) {
    const path = new Path2D();
    const x = s.w * (1 - ease.out(p));
    path.rect(x, 0, s.w - x + 1, s.h);
    return path;
  },
  seam(s, p) {
    const x = s.w * (1 - ease.out(p));
    s.c.fillStyle = SHADE;
    s.c.fillRect(x - 1.6 * s.u, 0, 1.6 * s.u, s.h);
  },
};

/* Pour it ------------------------------------------------------------------- */

const pourEdge = (s: Stage, p: number, x: number) => {
  let y = lerp(-26 * s.u, s.h + 14 * s.u, ease.inOut(p)) + Math.sin((x / s.w) * 8 + s.seed) * 3 * s.u;
  for (let i = 0; i < 5; i++) {
    const at = (0.1 + i * 0.2 + jitter(i + s.seed) * 0.06) * s.w;
    y += (5 + noise(i * 3 + s.seed) * 11) * s.u * Math.exp(-(((x - at) / ((4.6 + noise(i + 7) * 2) * s.u)) ** 4));
  }
  return y;
};

const pour: Kit = {
  voice: "round",
  fps: 0,
  colours: { main: "#6ff0c2", second: "#ffe066", paper: "#ffffff", ink: "#8f1d5c" },
  text: "#ffffff",
  strong: "#ffe98a",
  background(s) {
    const { c, w, h, u } = s;
    c.fillStyle = "#ff62ae";
    c.fillRect(0, 0, w, h);
    const blobs: [number, number, number, string][] = [
      [0.12, 0.92, 46, "#ff86c3"],
      [0.96, 0.1, 40, "#f0479a"],
      [0.72, 1.06, 34, "#ff9ccf"],
    ];
    blobs.forEach(([bx, by, r, colour], i) => {
      const x = bx * w + Math.sin(s.clock * 0.7 + i * 2) * 3 * u;
      const y = by * h + Math.cos(s.clock * 0.6 + i) * 3 * u;
      const wide = r * u * (1 + Math.sin(s.clock * 1.1 + i) * 0.04);
      c.fillStyle = colour;
      c.beginPath();
      c.ellipse(x, y, wide, r * u, 0, 0, 7);
      c.fill();
      c.fillStyle = "rgba(255, 255, 255, 0.42)";
      c.beginPath();
      c.ellipse(x - wide * 0.42, y - r * u * 0.56, wide * 0.2, r * u * 0.075, -0.6, 0, 7);
      c.fill();
    });
  },
  word(s, a) {
    const { c, u } = s;
    const k = ease.drop(a.p);
    const wobble = Math.exp(-a.p * 5) * Math.sin(a.p * 15);
    c.save();
    c.globalAlpha = clamp(a.p * 6);
    c.translate(a.x + a.w / 2, a.y + (k - 1) * 24 * u);
    c.scale(1 + wobble * 0.2, 1 - wobble * 0.26);
    c.translate(-a.w / 2, 0);
    c.lineJoin = "round";
    c.fillStyle = c.strokeStyle = "#b8226f";
    c.lineWidth = 1.7 * u;
    around(c, 0, 1 * u, () => {
      c.strokeText(a.text, 0, 0);
      c.fillText(a.text, 0, 0);
    });
    c.strokeText(a.text, 0, 0);
    const wet = c.createLinearGradient(0, -a.size * 0.75, 0, a.size * 0.1);
    const colour = a.strong ? (s.accent ?? this.strong) : this.text;
    wet.addColorStop(0, "#ffffff");
    wet.addColorStop(0.42, colour);
    wet.addColorStop(1, a.strong ? colour : "#ffd3e8");
    c.fillStyle = wet;
    c.fillText(a.text, 0, 0);
    c.restore();
  },
  piece(s, path, role) {
    const { c } = s;
    c.fillStyle = "#b8226f";
    around(c, 0, 0.075, () => c.fill(path));
    c.fillStyle = tint(s, this, role);
    c.fill(path);
    if (role === "ink") return;
    c.save();
    c.clip(path);
    c.fillStyle = "rgba(255, 255, 255, 0.5)";
    c.beginPath();
    c.ellipse(-0.34, -0.62, 0.42, 0.13, -0.35, 0, 7);
    c.fill();
    c.restore();
  },
  picture(s, image, box, p) {
    const { c, u } = s;
    const k = ease.drop(p);
    const wobble = Math.exp(-p * 5) * Math.sin(p * 13);
    c.save();
    c.translate(box.x + box.w / 2, box.y + box.h + (k - 1) * 60 * u);
    c.scale(1 + wobble * 0.08, 1 - wobble * 0.12);
    c.translate(-box.w / 2, -box.h);
    c.fillStyle = "#b8226f";
    c.fill(rounded(-2 * u, 0.4 * u, box.w + 4 * u, box.h + 3.4 * u, 5 * u));
    c.fillStyle = s.accent ?? "#ffffff";
    c.fill(rounded(-2 * u, -2 * u, box.w + 4 * u, box.h + 4 * u, 5 * u));
    c.clip(rounded(0, 0, box.w, box.h, 3.4 * u));
    c.drawImage(image, 0, 0, box.w, box.h);
    c.restore();
  },
  reveal(s, p) {
    const path = new Path2D();
    path.moveTo(-s.u, -40 * s.u);
    for (let i = 0; i <= 60; i++) {
      const x = (i / 60) * (s.w + 2 * s.u) - s.u;
      path.lineTo(x, pourEdge(s, p, x));
    }
    path.lineTo(s.w + s.u, -40 * s.u);
    path.closePath();
    return path;
  },
  seam(s, p) {
    const { c, u } = s;
    c.strokeStyle = "#ffd3e8";
    c.lineWidth = 1.4 * u;
    c.lineJoin = c.lineCap = "round";
    c.beginPath();
    for (let i = 0; i <= 60; i++) {
      const x = (i / 60) * (s.w + 2 * u) - u;
      c.lineTo(x, pourEdge(s, p, x) - 0.6 * u);
    }
    c.stroke();
  },
};

/* Machine it ---------------------------------------------------------------- */

const machine: Kit = {
  voice: "grotesk",
  fps: 0,
  colours: { main: "#c6ff3d", second: "#8b96a6", paper: "#dfe5ec", ink: "#0c0f13" },
  text: "#e6ebf1",
  strong: "#c6ff3d",
  background(s) {
    const { c, w, h, u } = s;
    c.drawImage(
      plate("machine", s, (d) => {
        d.fillStyle = "#13171c";
        d.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += Math.max(1, u * 0.16)) {
          const g = noise(y * 3.3);
          d.fillStyle = g > 0.5 ? `rgba(255,255,255,${(g - 0.5) * 0.11})` : `rgba(0,0,0,${(0.5 - g) * 0.4})`;
          d.fillRect(0, y, w, Math.max(1, u * 0.16));
        }
        d.strokeStyle = "#333c48";
        d.lineWidth = Math.max(1, 0.2 * u);
        d.strokeRect(4 * u, 4 * u, w - 8 * u, h - 8 * u);
        d.fillStyle = "#4a5563";
        for (let x = 4 * u; x < w - 4 * u; x += 4 * u) d.fillRect(x, h - 4 * u, 0.2 * u, -1.4 * u);
        for (const [x, y] of [
          [4, 4],
          [w / u - 4, 4],
          [4, h / u - 4],
          [w / u - 4, h / u - 4],
        ]) {
          d.fillStyle = "#6c7786";
          d.beginPath();
          d.arc(x * u, y * u, 1.1 * u, 0, 7);
          d.fill();
          d.fillStyle = "#13171c";
          d.fillRect((x - 0.8) * u, (y - 0.14) * u, 1.6 * u, 0.28 * u);
        }
      }),
      0,
      0,
    );
    const step = Math.floor(s.clock / s.beat);
    const inside = w - 12 * u;
    c.fillStyle = s.accent ?? this.colours.main;
    c.fillRect(6 * u + ((step * 9 * u) % inside), h - 4 * u - 0.35 * u, 4 * u, 0.7 * u);
  },
  word(s, a) {
    const { c, u } = s;
    c.save();
    c.beginPath();
    c.rect(a.x - u, a.y - a.size * 0.92, a.w + 2 * u, a.size * 1.2);
    c.clip();
    const y = a.y + (1 - ease.hard(a.p)) * a.size * 1.2;
    c.fillStyle = "#000000";
    c.fillText(a.text, a.x, y - 0.22 * u);
    c.fillStyle = "rgba(255, 255, 255, 0.4)";
    c.fillText(a.text, a.x, y + 0.2 * u);
    c.fillStyle = a.strong ? (s.accent ?? this.strong) : this.text;
    c.fillText(a.text, a.x, y);
    c.restore();
  },
  piece(s, path, role, unit) {
    const { c, u } = s;
    c.fillStyle = "#000000";
    around(c, 0, 0.045, () => c.fill(path));
    if (role === "main" || role === "ink") c.fillStyle = tint(s, this, role);
    else {
      const steel = c.createLinearGradient(0, -1, 0, 1);
      steel.addColorStop(0, role === "paper" ? "#eef2f6" : "#a3aebd");
      steel.addColorStop(0.5, role === "paper" ? "#b9c2ce" : "#6b7686");
      steel.addColorStop(1, role === "paper" ? "#dde3ea" : "#8b96a6");
      c.fillStyle = steel;
    }
    c.fill(path);
    c.strokeStyle = role === "ink" ? "#39424f" : "rgba(255, 255, 255, 0.55)";
    c.lineWidth = (0.25 * u) / unit;
    c.stroke(path);
  },
  picture(s, image, box, p) {
    const { c, u } = s;
    c.save();
    c.beginPath();
    c.rect(box.x - 3 * u, box.y - 3 * u, (box.w + 6 * u) * ease.hard(p), box.h + 6 * u);
    c.clip();
    c.fillStyle = "#2a313b";
    c.fillRect(box.x - 1.8 * u, box.y - 1.8 * u, box.w + 3.6 * u, box.h + 3.6 * u);
    c.strokeStyle = "#7d8898";
    c.lineWidth = 0.3 * u;
    c.strokeRect(box.x - 1.8 * u, box.y - 1.8 * u, box.w + 3.6 * u, box.h + 3.6 * u);
    c.drawImage(image, box.x, box.y, box.w, box.h);
    c.restore();
  },
  reveal({ w, h }, p) {
    const path = new Path2D();
    const slats = 5;
    for (let i = 0; i < slats; i++) {
      const wide = w * ease.hard(clamp((p - i * 0.07) / 0.7));
      path.rect(i % 2 ? w - wide : 0, (i * h) / slats, wide, h / slats + 1);
    }
    return path;
  },
};

/* My own style -------------------------------------------------------------- */

function custom(look: Look): Kit {
  const { ground, ink, accent, second, movement } = look;
  return {
    voice: look.voice,
    fps: movement === "stepped" ? 12 : 0,
    colours: { main: accent, second, paper: ground, ink },
    text: ink,
    strong: accent,
    background(s) {
      const { c, w, h, u } = s;
      c.fillStyle = ground;
      c.fillRect(0, 0, w, h);
      const side = s.seed % 2 < 1 ? 1 : 0;
      c.save();
      c.globalAlpha = 0.28;
      c.fillStyle = second;
      c.beginPath();
      c.arc(w * (side ? 1.02 : 0.96), h * (side ? 0.96 : 0.06) + Math.sin(s.clock * 0.6) * 2 * u, 34 * u, 0, 7);
      c.fill();
      c.restore();
      if (look.texture === "none") return;
      const marks = plate(`custom${look.texture}${ink}`, s, (d) => {
        d.fillStyle = d.strokeStyle = ink;
        if (look.texture === "grid" || look.texture === "lines") {
          d.globalAlpha = 0.16;
          d.lineWidth = Math.max(1, 0.14 * u);
          const gap = look.texture === "grid" ? 6 * u : 2.4 * u;
          for (let y = gap; y < h; y += gap) d.strokeRect(-1, y, w + 2, 0.01);
          if (look.texture === "grid") for (let x = gap; x < w; x += gap) d.strokeRect(x, -1, 0.01, h + 2);
        } else if (look.texture === "dots") {
          d.globalAlpha = 0.2;
          for (let y = 2 * u; y < h; y += 4 * u) {
            for (let x = 2 * u; x < w; x += 4 * u) {
              d.beginPath();
              d.arc(x, y, 0.45 * u, 0, 7);
              d.fill();
            }
          }
        } else if (look.texture === "stars") {
          for (let i = 0; i < 90; i++) {
            d.globalAlpha = 0.25 + noise(i) * 0.6;
            const size = (0.2 + noise(i + 9) * 0.5) * u;
            d.fillRect(noise(i * 1.7) * w, noise(i * 2.3 + 5) * h, size, size);
          }
        } else {
          const count = 5200;
          for (let i = 0; i < count; i++) {
            d.globalAlpha = noise(i * 0.7) * 0.16;
            const size = (0.12 + noise(i + 3) * 0.24) * u;
            d.fillRect(noise(i * 1.13) * w, noise(i * 1.91 + 2) * h, size, size);
          }
        }
      });
      c.drawImage(marks, 0, 0);
    },
    word(s, a) {
      const { c, u } = s;
      c.save();
      c.fillStyle = a.strong ? (s.accent ?? accent) : ink;
      if (movement === "soft") {
        const k = ease.out(a.p);
        c.globalAlpha = k;
        c.fillText(a.text, a.x, a.y + (1 - k) * 5 * u);
      } else if (movement === "stepped") {
        const k = ease.back(a.p);
        c.translate(a.x + a.w / 2, a.y - a.size * 0.35);
        c.rotate(jitter(a.index + s.seed) * 0.02);
        c.scale(k, k);
        c.fillText(a.text, -a.w / 2, a.size * 0.35);
      } else {
        c.beginPath();
        c.rect(a.x - u, a.y - a.size * 1.02, a.w + 2 * u, a.size * 1.36);
        c.clip();
        c.fillText(a.text, a.x, a.y + (1 - ease.hard(a.p)) * a.size * 1.3);
      }
      c.restore();
    },
    piece(s, path, role, unit) {
      const { c, u } = s;
      c.fillStyle = tint(s, this, role);
      c.fill(path);
      if (role === "paper") {
        c.strokeStyle = ink;
        c.lineWidth = (0.6 * u) / unit;
        c.stroke(path);
      }
    },
    picture(s, image, box, p) {
      const { c, u } = s;
      const k = movement === "soft" ? ease.out(p) : ease.hard(p);
      c.save();
      c.globalAlpha = clamp(p * 5);
      c.translate(0, (1 - k) * 14 * u);
      c.fillStyle = s.accent ?? accent;
      c.fill(rounded(box.x + 1.8 * u, box.y + 1.8 * u, box.w, box.h, 1.6 * u));
      c.clip(rounded(box.x, box.y, box.w, box.h, 1.6 * u));
      c.drawImage(image, box.x, box.y, box.w, box.h);
      c.restore();
    },
    reveal({ w, h }, p) {
      const path = new Path2D();
      if (movement === "soft") {
        path.arc(w * 0.5, h * 0.55, Math.hypot(w, h) * 0.62 * ease.inOut(p), 0, 7);
      } else if (movement === "stepped") {
        const cell = Math.max(w, h) / 12;
        for (let y = 0; y < h; y += cell) {
          for (let x = 0; x < w; x += cell) {
            if (noise(x * 0.37 + y * 1.91) < p * 1.05) path.rect(x, y, cell + 1, cell + 1);
          }
        }
      } else {
        const x = lerp(-h * 0.2, w + 2, ease.inOut(p));
        path.moveTo(-1, -1);
        path.lineTo(x + h * 0.2, -1);
        path.lineTo(x, h + 1);
        path.lineTo(-1, h + 1);
        path.closePath();
      }
      return path;
    },
  };
}

const HOUSE: Record<HouseStyleId, Kit> = { draw, sew, print, build, pour, machine };

export const DEFAULT_LOOK: Look = {
  ground: "#f4f8fd",
  ink: "#111822",
  accent: "#3459e8",
  second: "#ffb547",
  voice: "grotesk",
  texture: "none",
  movement: "snappy",
};

const customs = new Map<string, Kit>();

export function kitFor(board: Storyboard, style = board.style): Kit {
  if (style !== "custom") return HOUSE[houseStyleFor(style)];
  const look = board.look ?? DEFAULT_LOOK;
  const key = JSON.stringify(look);
  let kit = customs.get(key);
  if (!kit) customs.set(key, (kit = custom(look)));
  return kit;
}
