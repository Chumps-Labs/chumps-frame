/** A winter camp at night, painted into a small picture where every pixel is one square on the page. */

type RGB = readonly [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as RGB;
const pack = ([r, g, b]: RGB) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
const hash = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** From the colour of the page down to the night. */
const DUSK = ["#e9f1fb", "#cfe0fa", "#a9c3f3", "#7d9de6", "#5474cc", "#3650a6", "#22357c", "#16245a", "#101a45"].map(rgb);
const BAND_ROWS = 7;
const SKY_LOW = ["#101a45", "#14204f", "#1a295f", "#223472"].map(rgb);
const HILLS = ["#2b3f80", "#3a5196", "#5068ae"].map(rgb);
const SNOW = ["#6c86c9", "#7d97d6", "#93abe2", "#afc3ee"].map(rgb);
const FUR = ["#142c8c", "#1c3cb4", "#2a4fdc", "#3a62f2", "#5d82fb", "#86a4ff"].map(rgb);
const BARK = ["#2f1b1c", "#452a24", "#5e3a2a", "#7a4c34", "#94633f"].map(rgb);
const FIRE = ["", "#5a1410", "#8c1f12", "#c43614", "#ee5a18", "#ff8a24", "#ffb63c", "#ffdc6e", "#fff4c2"].map((c) => (c ? pack(rgb(c)) : 0));
const WHITE = rgb("#ffffff");
const OUTLINE = rgb("#0f1f66");
const SCARF = [rgb("#e23a34"), rgb("#b5262c")];

/** Trees as fractions of the width, with a height in squares and how far back they stand. */
const TREES = [
  { x: 0.045, tall: 40, back: 3 },
  { x: 0.135, tall: 22, back: 11 },
  { x: 0.235, tall: 31, back: 7 },
  { x: 0.33, tall: 15, back: 14 },
  { x: 0.69, tall: 17, back: 13 },
  { x: 0.775, tall: 34, back: 6 },
  { x: 0.875, tall: 20, back: 11 },
  { x: 0.965, tall: 44, back: 2 },
];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
const FIRE_W = 28;
const FIRE_H = 31;
const GLOW = 58;

export interface Night {
  /** Draw the next frame into the picture. `look` is where the pointer is, in squares. */
  step: (time: number, look: { x: number; y: number } | null) => void;
}

export function paintNight(pixels: Uint32Array, cols: number, rows: number): Night {
  /** Everything that stands still. */
  const still = new Uint32Array(cols * rows);
  /** What the fire can light up. The sky stays dark. */
  const solid = new Uint8Array(cols * rows);
  let target: Uint32Array = still;

  const put = (x: number, y: number, colour: RGB, isSolid = false) => {
    if (x < 0 || y < 0 || x >= cols || y >= rows) return;
    target[(y | 0) * cols + (x | 0)] = pack(colour);
    if (isSolid) solid[(y | 0) * cols + (x | 0)] = 1;
  };
  const veil = (x: number, y: number, colour: RGB, alpha: number) => {
    if (x < 0 || y < 0 || x >= cols || y >= rows) return;
    const at = (y | 0) * cols + (x | 0);
    const was = pixels[at];
    pixels[at] = pack([0, 8, 16].map((shift, i) => Math.round(((was >> shift) & 255) * (1 - alpha) + colour[i] * alpha)) as unknown as RGB);
  };

  const floor = rows - 34;
  const camp = Math.round(cols / 2);
  const small = cols < 150;

  /* Sky. Each band breaks into dashes where it meets the next one. */
  const dusk = DUSK.length * BAND_ROWS;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const dash = hash(Math.floor((x + Math.floor(hash(y, 3) * 7)) / (1 + Math.floor(hash(y, 9) * 3))), y);
      if (y < dusk) {
        const deep = y / BAND_ROWS - 0.5 + (dash - 0.5) * 1.5;
        put(x, y, DUSK[clamp(Math.round(deep), 0, DUSK.length - 1)]);
      } else {
        const deep = ((y - dusk) / Math.max(1, floor - dusk)) * SKY_LOW.length - 0.5 + (dash - 0.5) * 1.1;
        put(x, y, SKY_LOW[clamp(Math.round(deep), 0, SKY_LOW.length - 1)]);
      }
    }
  }
  const stars = Array.from({ length: Math.round(cols / 4) }, (_, i) => ({
    x: Math.floor(hash(i, 1) * cols),
    y: Math.floor(dusk - 8 + hash(i, 2) * (floor - dusk - 14)),
    beat: 0.6 + hash(i, 4) * 1.8,
    big: hash(i, 5) > 0.88,
  }));

  /* A thin moon. */
  const moon = { x: Math.round(cols * (small ? 0.84 : 0.86)), y: floor - (small ? 58 : 66), r: small ? 6 : 8 };
  for (let y = -moon.r; y <= moon.r; y++) {
    for (let x = -moon.r; x <= moon.r; x++) {
      if (Math.hypot(x, y) > moon.r || Math.hypot(x + moon.r * 0.55, y + moon.r * 0.3) < moon.r * 0.92) continue;
      put(moon.x + x, moon.y + y, rgb(hash(x, y) > 0.85 ? "#cfdcfb" : "#f3f6ff"));
    }
  }

  /* Long, low dunes of snow. */
  const ridge = (x: number, i: number) =>
    floor - 14 + i * 5 - Math.round(Math.sin(x * (0.021 - i * 0.004) + i * 2.1) * (5 - i) + Math.sin(x * 0.047 + i) * 1.6);
  HILLS.forEach((colour, i) => {
    for (let x = 0; x < cols; x++) {
      const top = ridge(x, i);
      for (let y = top; y < rows; y++) put(x, y, y === top || (y < top + 3 && hash(x >> 1, y + i) > 0.6) ? HILLS[Math.min(2, i + 1)] : colour, true);
    }
  });
  for (let x = 0; x < cols; x++) {
    const top = floor + Math.round(Math.sin(x * 0.03) * 1.5);
    for (let y = top; y < rows; y++) {
      const deep = (y - top) / (rows - top);
      const dash = hash(Math.floor(x / (2 + (y % 3))), y);
      put(x, y, SNOW[clamp(Math.round(2.6 - deep * 2.8 + (dash - 0.5) * 1.3), 0, 3)], true);
    }
  }

  /* Trees. The ones further back are smaller, bluer and drawn first. */
  for (const tree of [...TREES].sort((a, b) => b.back - a.back)) {
    const tall = Math.round(tree.tall * (small ? 0.72 : 1));
    const foot = floor + 5 - tree.back;
    const mid = Math.round(tree.x * cols);
    const near = 1 - tree.back / 18;
    const dark = rgb(near > 0.6 ? "#0d1738" : near > 0.4 ? "#16234f" : "#1f3068");
    const lit = rgb(near > 0.6 ? "#1b2b60" : near > 0.4 ? "#24377a" : "#2c418a");
    const frost = rgb(near > 0.6 ? "#c6d5f8" : near > 0.4 ? "#9db3e8" : "#7c94d2");
    for (let y = 0; y < 3; y++) for (let x = -1; x <= 0; x++) put(mid + x, foot + y - 2, rgb("#2a1d2c"), true);
    const tiers = tall > 30 ? 4 : 3;
    for (let t = 0; t < tiers; t++) {
      const high = Math.round((tall / tiers) * 1.45);
      const top = foot - 2 - tall + Math.round((t * (tall - high)) / Math.max(1, tiers - 1));
      const wide = Math.round(tall * (0.13 + (0.2 * (t + 1)) / tiers));
      for (let y = 0; y < high; y++) {
        // Two rows a step, so the edge reads as squares.
        const half = Math.max(0, Math.round(((Math.floor(y / 2) * 2 + 1) / high) * wide));
        for (let x = -half; x <= half; x++) {
          const edge = Math.abs(x) >= half - 1 && y > 1;
          const snowy = (y < 2 || (edge && x < half * 0.4)) && hash(mid + x, top + y) > 0.25;
          put(mid + x, top + y, snowy ? frost : x < -half * 0.2 && hash(x, y + t) > 0.45 ? lit : dark, true);
        }
      }
    }
  }

  /* The camp: someone sitting on a log by the fire, warming their hands. */
  const who = { x: camp - 21, y: floor + 11 };
  const fire = { x: camp + 25, y: floor + 11 };
  const stroke = (x0: number, y0: number, x1: number, y1: number, r: number, from: number, flat: boolean) => {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
    for (let i = 0; i <= steps; i++) {
      const cx = x0 + ((x1 - x0) * i) / steps;
      const cy = y0 + ((y1 - y0) * i) / steps;
      for (let y = Math.floor(cy - r); y <= cy + r; y++) {
        for (let x = Math.floor(cx - r); x <= cx + r; x++) {
          if (Math.hypot(x - cx, y - cy) <= r) put(x, y, flat ? OUTLINE : FUR[clamp(from + (hash(x, y) > 0.6 ? 1 : 0) + (y < cy - r * 0.4 ? 1 : 0), 0, 5)], true);
        }
      }
    }
  };
  /** A dark edge keeps limbs apart from the body behind them. */
  const limb = (x0: number, y0: number, x1: number, y1: number, r: number, from: number) => {
    stroke(x0, y0, x1, y1, r + 1, from, true);
    stroke(x0, y0, x1, y1, r, from, false);
  };
  const shade = (x: number, y: number, wide: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -wide; dx <= wide; dx++) if (Math.abs(dx) < wide - Math.abs(dy) * 3 || hash(dx, dy) > 0.5) put(x + dx, y + dy, rgb("#465fa8"), true);
  };
  shade(who.x - 2, who.y + 1, 27);
  shade(fire.x, fire.y + 2, 15);
  const { x: wx, y: wy } = who;
  /** The top of the log, where the body rests. */
  const seat = wy - 10;

  /* The log: ridged bark, snow left along the top, and a sawn end with rings towards the fire. */
  const log = { left: wx - 26, right: wx + 19, mid: wy - 5, half: 5.5 };
  for (let x = log.left; x <= log.right; x++) {
    // The far end is broken off, not sawn.
    const ragged = x < log.left + 3 ? Math.round(hash(x, 5) * 3) : 0;
    const bump = hash(Math.floor(x / 5), 8) > 0.6 ? 1 : 0;
    for (let y = Math.round(-log.half) - bump + ragged; y <= log.half - ragged; y++) {
      const round = 3 - ((y + log.half) / (log.half * 2)) * 3;
      const ridge = hash(Math.floor((x + (y & 1) * 3) / 6), y) > 0.66 ? -1 : 0;
      put(x, log.mid + y, BARK[clamp(Math.round(round + ridge + (hash(x, y) - 0.5) * 0.7), 0, 4)], true);
    }
    if (hash(Math.floor(x / 4), 31) > 0.42) for (let y = 0; y < 2; y++) put(x, log.mid - Math.round(log.half) - bump + y, y ? rgb("#d3e0fb") : WHITE, true);
  }
  for (let i = 0; i < 7; i++) for (let x = 0; x < 3; x++) put(log.left + 7 - Math.round(i * 0.5) + x, log.mid - 5 - i, i === 6 ? WHITE : BARK[x === 0 ? 3 : 2 - (x >> 1)], true);
  for (let y = -6; y <= 6; y++) {
    for (let x = -4; x <= 4; x++) {
      const d = Math.hypot(x / 3.6, y / 6);
      if (d > 1.04) continue;
      put(log.right + x, log.mid + y, d > 0.84 ? BARK[1] : rgb(["#e2b07c", "#c98f5c", "#e2b07c", "#c98f5c", "#d9a26c"][Math.floor(d * 5)]), true);
    }
  }

  // Sitting: a round body on the log, thighs towards us, shins hanging down in front of the bark.
  for (let y = -20; y <= 1; y++) {
    const half = Math.round(8 + Math.sin(((y + 20) / 21) * Math.PI * 0.62) * 3.4);
    for (let x = -half; x <= half; x++) put(wx + x, seat + y, FUR[clamp(1 + (hash(x, y) > 0.62 ? 1 : 0) - (Math.abs(x) > half - 2 ? 1 : 0), 0, 5)], true);
  }
  for (const side of [-1, 1]) {
    limb(wx + side * 7, seat + 1, wx + side * 8, wy - 1, 2.4, 1);
    limb(wx + side * 4, seat - 2, wx + side * 7, seat, 3.1, 2);
  }
  for (const [bx, bw] of [[wx - 13, 8], [wx + 5, 8]]) for (let y = 0; y <= 3; y++) for (let x = 0; x < bw + (y > 1 ? 1 : 0); x++) put(bx + x, wy + y, rgb(y === 3 ? "#0c1330" : y === 0 ? "#e8effe" : "#2b3a7a"), true);

  /* The head: a square, puffy ball of blue fur. */
  const head = { x: wx, y: seat - 35, w: 20, h: 18 };
  for (let y = -head.h - 2; y <= head.h + 2; y++) {
    for (let x = -head.w - 2; x <= head.w + 2; x++) {
      const round = (Math.abs(x / head.w) ** 4 + Math.abs(y / head.h) ** 4) ** 0.25;
      if (round > 1 + (hash(x * 3, y * 7) - 0.35) * 0.13) continue;
      const light = 2.5 - (x / head.w) * 0.9 - (y / head.h) * 1.3 - (round > 0.86 ? 1 : 0);
      // Hairs hang down, so they are two squares tall.
      put(head.x + x, head.y + y, FUR[clamp(Math.round(light + (hash(x, (y + (x & 1)) >> 1) - 0.5) * 2.4), 0, 5)], true);
    }
  }
  const thread = rgb("#3459e8");
  for (const [bx, high] of [[-13, 6], [-6, 13], [2, 9], [9, 6]]) {
    for (let y = 0; y < high; y++) {
      for (let x = 0; x < 5; x++) {
        if ((x === 0 || x === 4) && (y === 0 || y === high - 1)) continue;
        // A dashed seam down the middle of the tall ones.
        const seam = x === 2 && y > 1 && y < high - 2 && y % 3 !== 1;
        put(head.x + bx + x, head.y + 14 - y, seam && high > 6 ? thread : rgb(x === 4 ? "#cbd8f8" : "#ffffff"), true);
      }
    }
  }
  /* Crossed logs in a ring of stones. */
  for (let i = -9; i <= 9; i++) {
    for (let k = 0; k < 3; k++) {
      put(fire.x + i, fire.y - 1 + k - Math.round(i * 0.22), rgb(k === 0 ? "#8a5a3c" : k === 1 ? "#5e3a2a" : "#3a2220"), true);
      put(fire.x + i, fire.y - 1 + k + Math.round(i * 0.22), rgb(k === 0 ? "#9c6844" : k === 1 ? "#6a4230" : "#42271f"), true);
    }
  }
  for (const sx of [-13, -9, -4, 1, 6, 11]) for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) if (!(y === 0 && (x === 0 || x === 3))) put(fire.x + sx + x, fire.y + 2 + y, rgb(y === 0 ? "#8b97bd" : "#4a5684"), true);

  /* How much of the fire each square gets, worked out once. */
  const warm: { at: number; share: number; grain: number }[] = [];
  for (let y = Math.max(0, fire.y - 50); y < rows; y++) {
    for (let x = Math.max(0, fire.x - GLOW); x < Math.min(cols, fire.x + GLOW); x++) {
      const at = y * cols + x;
      if (!solid[at]) continue;
      const share = 1 - Math.hypot(x - fire.x, (y - fire.y + 6) * 1.35) / GLOW;
      if (share > 0) warm.push({ at, share: share ** 1.5, grain: BAYER[(y & 3) * 4 + (x & 3)] });
    }
  }

  target = pixels;
  const flakes = Array.from({ length: Math.round((cols * rows) / 420) }, (_, i) => ({
    x: hash(i, 11) * cols,
    y: hash(i, 12) * rows,
    near: hash(i, 13),
  }));
  const gusts = Array.from({ length: small ? 4 : 7 }, (_, i) => ({ x: hash(i, 21) * cols * 1.4 - cols * 0.3, y: 0, long: 0, speed: 0, seed: i }));
  const blow = (g: (typeof gusts)[number], from: number) => {
    g.seed += 17;
    g.x = from;
    g.y = floor - 40 + hash(g.seed, 1) * 58;
    g.long = 16 + hash(g.seed, 2) * 26;
    g.speed = 1.5 + hash(g.seed, 3) * 1.6;
  };
  gusts.forEach((g) => blow(g, g.x));
  const sparks: { x: number; y: number; left: number }[] = [];
  const eye = { x: 0, y: 0 };
  let blinkAt = 2.5;
  let frame = 0;

  /** Smooth noise that repeats nowhere near the size of the fire. */
  const swirl = (x: number, y: number) => {
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - ix, y - iy].map((v) => v * v * (3 - 2 * v));
    const top = hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx;
    const low = hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx;
    return top * (1 - fy) + low * fy;
  };
  /** Colour of the flame at a square, 0 for none. `up` is 0 at the logs and 1 at the tip. */
  const flame = (x: number, up: number, time: number, wind: number) => {
    const lean = up * up * (wind * 5 + Math.sin(time * 5) * 1.6) + Math.sin(time * 7 - up * 6) * up * 1.4;
    const half = 8.5 * (1 - up) ** 0.7 * (up < 0.12 ? 0.8 + up * 1.7 : 1);
    const side = Math.abs(x - lean) / Math.max(0.6, half);
    const tongues = swirl(x * 0.3 + 40, up * 5 + time * 5.5) * 0.75 + swirl(x * 0.7, up * 9 + time * 8) * 0.35;
    return clamp(Math.round((1.25 - side * 0.85 - up * 0.95 + (tongues - 0.55) * 0.95) * 8), 0, 8);
  };

  const face = (time: number, look: { x: number; y: number } | null) => {
    // Without a pointer they watch the fire.
    const to = look ?? { x: fire.x, y: fire.y - 8 };
    const far = Math.hypot(to.x - head.x, to.y - head.y) || 1;
    const pull = Math.min(1, far / 14);
    eye.x += (((to.x - head.x) / far) * 2.4 * pull - eye.x) * 0.45;
    eye.y += (((to.y - head.y) / far) * 2.4 * pull - eye.y) * 0.45;
    if (time > blinkAt + 0.16) blinkAt = time + 2.2 + Math.random() * 3.4;
    const shut = time > blinkAt;
    for (const side of [-1, 1]) {
      const ex = head.x + side * 7;
      const ey = head.y - 7;
      for (let y = -7; y <= 7; y++) {
        for (let x = -7; x <= 7; x++) {
          const d = Math.hypot(x, y);
          if (d > 6.6) continue;
          if (d > 5.5) put(ex + x, ey + y, rgb("#0f1f66"));
          else if (shut) put(ex + x, ey + y, y === 1 && d < 5 ? rgb("#0f1f66") : FUR[3]);
          else {
            const p = Math.hypot(x - eye.x, y - eye.y);
            const glint = Math.abs(x - Math.round(eye.x) + 1.5) < 1 && Math.abs(y - Math.round(eye.y) + 1.5) < 1;
            put(ex + x, ey + y, p < 3.3 ? (glint ? WHITE : rgb("#070b16")) : WHITE);
          }
        }
      }
    }
  };

  return {
    step(time, look) {
      frame++;
      const wind = 0.5 + Math.sin(time * 0.5) * 0.3 + Math.sin(time * 1.7) * 0.2;
      pixels.set(still);

      for (const star of stars) {
        const bright = Math.sin(time * star.beat + star.x) * 0.5 + 0.5;
        if (still[star.y * cols + star.x] === pack(WHITE)) continue;
        veil(star.x, star.y, WHITE, 0.25 + bright * 0.7);
        if (star.big && bright > 0.6) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) veil(star.x + dx, star.y + dy, WHITE, 0.35);
      }

      face(time, look);

      /* A red scarf, its loose end out in the wind. */
      for (let x = -11; x <= 11; x++) for (let y = 0; y < 3; y++) put(who.x + x, seat - 17 + y + (Math.abs(x) > 8 ? -1 : 0), SCARF[(x + y) % 5 === 0 ? 1 : 0]);
      for (let i = 0; i < 15; i++) {
        const lift = Math.round(Math.sin(time * 6 - i * 0.55) * (i / 15) * (1 + wind * 2) + i * (0.5 - wind * 0.45));
        for (let y = 0; y < 3; y++) put(who.x - 11 - i, seat - 17 + y + lift, SCARF[i % 5 === 4 || y === 2 ? 1 : 0]);
      }
      /* Hands out to the fire. They rub now and then. */
      const rub = Math.sin(time * 0.9) > 0.3 ? Math.round(Math.sin(time * 9)) : 0;
      for (const [sx, sy, hx, hy, tone] of [[8, -13, 24, -10 - rub, 1], [6, -10, 22, -5 + rub, 2]]) {
        limb(who.x + sx, seat + sy, who.x + hx, seat + hy, 1.9, tone);
        stroke(who.x + hx, seat + hy, who.x + hx + 1, seat + hy, 2.3, 4, false);
      }

      const flicker = 0.86 + Math.sin(time * 11) * 0.05 + Math.sin(time * 5.3) * 0.06 + Math.random() * 0.05;
      for (const { at, share, grain } of warm) {
        // Six steps of light, broken up like the sky.
        const level = Math.floor(share * flicker * 6 + grain) / 6;
        if (level <= 0) continue;
        const was = pixels[at];
        const r = Math.min(255, (was & 255) + 190 * level);
        const g = Math.min(255, ((was >> 8) & 255) + 74 * level);
        const b = Math.max(0, ((was >> 16) & 255) - 70 * level);
        pixels[at] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
      }
      for (let y = 0; y < FIRE_H; y++) {
        for (let x = 0; x < FIRE_W; x++) {
          const colour = FIRE[flame(x - FIRE_W / 2, 1 - (y + 1) / FIRE_H, time, wind)];
          const px = fire.x - FIRE_W / 2 + x;
          const py = fire.y + 1 - FIRE_H + y;
          if (colour && px >= 0 && px < cols && py >= 0) pixels[py * cols + px] = colour;
        }
      }
      if (Math.random() < 0.3) sparks.push({ x: fire.x + (Math.random() - 0.5) * 8, y: fire.y - 16, left: 16 + Math.random() * 18 });
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.y -= 0.9 + Math.random() * 0.5;
        s.x += wind * 0.9 + (Math.random() - 0.5) * 1.4;
        if (--s.left <= 0) sparks.splice(i, 1);
        else put(s.x, s.y, rgb(s.left > 12 ? "#ffd36b" : "#ff8a2a"));
      }

      /* Wind: long broken lines with a curl at the end, and snow that rides on them. */
      for (const g of gusts) {
        g.x += g.speed * (0.7 + wind * 0.8);
        if (g.x - g.long > cols) blow(g, -10 - Math.random() * cols * 0.4);
        for (let i = 0; i < g.long; i++) {
          if ((i + g.seed) % 9 === 0) continue;
          const y = g.y + Math.round(Math.sin((g.x - i) * 0.05 + g.seed) * 2.4);
          veil(g.x - i, y, WHITE, 0.42 * (1 - Math.abs(i / g.long - 0.35)));
        }
        const curl = [[1, 0], [2, -1], [3, -2], [2, -4], [1, -4], [0, -3]];
        for (const [dx, dy] of curl) veil(g.x + dx, g.y + Math.round(Math.sin(g.x * 0.05 + g.seed) * 2.4) + dy, WHITE, 0.32);
      }
      for (const f of flakes) {
        f.x += (0.35 + f.near * 0.9) * (0.4 + wind);
        f.y += 0.18 + f.near * 0.4;
        if (f.y >= rows) f.y = dusk * 0.5;
        if (f.x >= cols) f.x -= cols;
        // They only show once it is dark enough.
        const dark = clamp((f.y - dusk * 0.45) / (dusk * 0.5), 0, 1);
        if (dark > 0) veil(f.x, f.y, WHITE, dark * (0.35 + f.near * 0.6));
      }
    },
  };
}
