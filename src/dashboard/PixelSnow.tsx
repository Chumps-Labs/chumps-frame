"use client";

import { useEffect, useRef } from "react";
import { reducedMotion } from "@/ui/motion";
import { sweepSound } from "@/ui/sound";

/** One pixel of snow, in CSS px. */
const CELL = 4;
/** How long an untouched drift takes to grow, before the snowfall calms down. */
const FILL_SECONDS = 110;
/** Height of a full grown drift, as a share of the screen. */
const DRIFT = 0.17;
/** What is left of the snowfall once the drift is full grown. */
const CALM = 0.16;
/** While a film is being made it never calms down further than this. */
const BUSY = 0.6;
/** Squares swept in one frame that count as a full stroke. */
const STROKE = 130;
const FRAME_MS = 1000 / 30;
/** Reach of the pointer, in cells. */
const BRUSH = 10;
const CRUMB_FRAMES = 16;
const MAX_CRUMBS = 1600;
/** Pale, so words stay easy to read once they are snowed under. */
const SHADES = ["#dce7f8", "#d3e1f6", "#cbdbf4", "#c3d5f2", "#d7e4f7", "#b6ccf3"];

/** Canvas pixels are stored as ABGR on every machine a browser runs on. */
const pack = (r: number, g: number, b: number) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const COLOURS = SHADES.map((hex) => {
  const [r, g, b] = channels(hex);
  return pack(r, g, b);
});
const smooth = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const anyColour = () => COLOURS[(Math.random() * COLOURS.length) | 0];

/** What lies on top of the snow. Using it must not sweep what is behind. */
const COVER = "[data-over-snow], .card, button, a, input, textarea, select, img, video, dialog";

interface Flake {
  x: number;
  y: number;
  speed: number;
  colour: number;
}
interface Crumb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  left: number;
  colour: number;
}

/**
 * Tiny squares drift down and pile up behind the page. The drift grows ever slower: near its full
 * height it settles under the new snow, so it keeps snowing and never gets deeper. It snows harder while
 * `busy`. The pointer sweeps the squares away: what it touches crumbles, and what was resting on that slides down. One canvas pixel is one square, so
 * the browser does the scaling and a frame is a single small image.
 */
export function PixelSnow({ busy = false }: { busy?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const hurry = useRef(busy);
  useEffect(() => {
    hurry.current = busy;
  }, [busy]);

  useEffect(() => {
    const canvas = ref.current;
    // Every frame is written pixel by pixel, which is cheapest when the canvas stays in main memory.
    const c = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !c) return;
    const calm = reducedMotion();

    let cols = 0;
    let rows = 0;
    /** Resting squares, row by row from the top. 0 is empty. */
    let rest = new Uint32Array(0);
    let image: ImageData | null = null;
    let pixels = new Uint32Array(0);
    let settled = 0;
    /** How deep the snow is in each column, and how deep it may get. */
    let depth = new Uint16Array(0);
    let limit = new Float32Array(0);
    let goal = 1;
    let owed = 0;
    let flakes: Flake[] = [];
    let crumbs: Crumb[] = [];
    /** Columns with a gap that the squares above still have to fall into. */
    let loose = new Uint8Array(0);
    let frame = 0;
    let last = 0;
    let brush: { x: number; y: number } | null = null;
    let swept = 0;

    const show = () => {
      if (!image) return;
      pixels.set(rest);
      for (const f of flakes) {
        const y = f.y | 0;
        if (y >= 0 && y < rows) pixels[y * cols + f.x] = f.colour;
      }
      for (const p of crumbs) {
        const x = p.x | 0;
        const y = p.y | 0;
        if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
        const alpha = Math.round((p.left / CRUMB_FRAMES) * 255);
        pixels[y * cols + x] = ((p.colour & 0xffffff) | (alpha << 24)) >>> 0;
      }
      c.putImageData(image, 0, 0);
    };

    const land = (x: number, y: number, colour: number) => {
      rest[y * cols + x] = colour;
      depth[x]++;
      settled++;
    };

    /** The lowest square of a column gives way, and the ones above sink into its place. */
    const settle = (x: number) => {
      for (let y = rows - 1; y >= 0; y--) {
        if (!rest[y * cols + x]) continue;
        rest[y * cols + x] = 0;
        depth[x]--;
        settled--;
        loose[x] = 1;
        return;
      }
    };

    const fall = () => {
      const kept: Flake[] = [];
      for (const f of flakes) {
        const target = Math.min(rows - 1, (f.y + f.speed) | 0);
        let y = Math.max(-1, f.y | 0);
        let landed = false;
        while (y < target || y === rows - 1) {
          if (y + 1 < rows && !rest[(y + 1) * cols + f.x]) {
            y++;
            continue;
          }
          // Blocked. Slide off a steep pile, otherwise stay.
          if (y >= 0 && y + 1 < rows) {
            const side = Math.random() < 0.5 ? -1 : 1;
            const step = [side, -side].find((d) => {
              const x = f.x + d;
              return x >= 0 && x < cols && !rest[y * cols + x] && !rest[(y + 1) * cols + x];
            });
            if (step) {
              f.x += step;
              y++;
              continue;
            }
          }
          if (y >= 0) {
            land(f.x, y, f.colour);
            const full = depth[f.x] / limit[f.x];
            if (Math.random() < smooth(0.6, 1, full)) settle(f.x);
            if (full > 1.1) settle(f.x);
          }
          landed = true;
          break;
        }
        if (landed) continue;
        f.y = Math.max(y, f.y + f.speed);
        kept.push(f);
      }
      flakes = kept;
    };

    /** Everything above a gap moves down one square a frame. */
    const slump = () => {
      for (let x = 0; x < cols; x++) {
        if (!loose[x]) continue;
        let moved = false;
        for (let y = rows - 1; y > 0; y--) {
          const here = y * cols + x;
          const above = here - cols;
          if (!rest[here] && rest[above]) {
            rest[here] = rest[above];
            rest[above] = 0;
            moved = true;
          }
        }
        if (!moved) loose[x] = 0;
      }
    };

    const sweep = () => {
      if (!brush) return;
      const { x: bx, y: by } = brush;
      brush = null;
      let gone = 0;
      for (let y = Math.max(0, Math.ceil(by - BRUSH)); y <= Math.min(rows - 1, by + BRUSH); y++) {
        for (let x = Math.max(0, Math.ceil(bx - BRUSH)); x <= Math.min(cols - 1, bx + BRUSH); x++) {
          const at = y * cols + x;
          if (!rest[at]) continue;
          const far = Math.hypot(x - bx, y - by);
          // A ragged edge, so it breaks up and is not punched out.
          if (far > BRUSH * (0.72 + Math.random() * 0.28)) continue;
          if (crumbs.length < MAX_CRUMBS) {
            crumbs.push({
              x,
              y,
              vx: ((x - bx) / (far || 1)) * Math.random() * 0.9,
              vy: -Math.random() * 0.8,
              left: CRUMB_FRAMES * (0.5 + Math.random() * 0.5),
              colour: COLOURS[COLOURS.length - 1],
            });
          }
          rest[at] = 0;
          loose[x] = 1;
          depth[x]--;
          gone++;
        }
      }
      settled -= gone;
      swept += gone;
    };

    const crumble = () => {
      crumbs = crumbs.filter((p) => {
        p.vy += 0.16;
        p.x += p.vx;
        p.y += p.vy;
        return --p.left > 0;
      });
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < FRAME_MS - 2) return;
      const seconds = Math.min(0.1, (now - last) / 1000);
      last = now;

      sweep();
      if (swept > 4) sweepSound(swept / STROKE);
      swept = 0;
      slump();
      fall();
      crumble();

      owed += ((goal * seconds) / FILL_SECONDS) * (1 - (1 - (hurry.current ? BUSY : CALM)) * smooth(0.25, 0.95, settled / goal));
      for (; owed >= 1; owed--) {
        const x = (Math.random() * cols) | 0;
        if (!rest[x]) flakes.push({ x, y: -1 - Math.random() * 3, speed: 0.5 + Math.random() * 0.8, colour: anyColour() });
      }
      show();
    };
    const play = () => {
      if (calm || frame || document.hidden || !cols) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const pause = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    const fit = () => {
      const nextCols = Math.ceil(canvas.clientWidth / CELL);
      const nextRows = Math.ceil(canvas.clientHeight / CELL);
      if (!nextCols || !nextRows || (nextCols === cols && nextRows === rows)) return;
      const before = { rest, cols, rows };
      cols = canvas.width = nextCols;
      rows = canvas.height = nextRows;
      rest = new Uint32Array(cols * rows);
      loose = new Uint8Array(cols).fill(1);
      depth = new Uint16Array(cols);
      limit = Float32Array.from({ length: cols }, (_, x) => rows * (DRIFT + Math.sin(x * 0.021 + 0.6) * 0.035 + Math.sin(x * 0.057) * 0.014));
      goal = limit.reduce((sum, height) => sum + height, 0);
      image = c.createImageData(cols, rows);
      pixels = new Uint32Array(image.data.buffer);
      flakes = flakes.filter((f) => f.x < cols && f.y < rows);
      settled = 0;
      if (before.cols) {
        // Keep what has piled up, measured from the floor.
        for (let up = 1; up <= Math.min(rows, before.rows); up++) {
          for (let x = 0; x < cols; x++) {
            // A wider screen gets the drift again, mirrored, so it does not end in a cliff.
            const turn = x % (before.cols * 2);
            const from = turn < before.cols ? turn : before.cols * 2 - 1 - turn;
            const colour = before.rest[(before.rows - up) * before.cols + from];
            if (colour) land(x, rows - up, colour);
          }
        }
      } else {
        // A dusting to begin with. Without motion this is the whole picture.
        for (let x = 0; x < cols; x++) {
          const wave = Math.sin(x * 0.045) * 2 + Math.sin(x * 0.013 + 1) * 3;
          const height = Math.max(1, Math.round((calm ? rows * 0.12 : 6) + wave + Math.random() * 1.5));
          for (let up = 1; up <= Math.min(rows, height); up++) land(x, rows - up, anyColour());
        }
      }
      show();
      play();
    };

    const move = (event: PointerEvent) => {
      if (calm) return;
      // Only the bare snow can be swept, not what shows through behind something else.
      const on = event.target instanceof Element ? event.target : null;
      if (!on || !canvas.parentElement?.contains(on) || on.closest(COVER)) return;
      const box = canvas.getBoundingClientRect();
      const x = (event.clientX - box.left) / CELL;
      const y = (event.clientY - box.top) / CELL;
      if (x < -BRUSH || y < -BRUSH || x > cols + BRUSH || y > rows + BRUSH) return;
      brush = { x, y };
      play();
    };
    const tab = () => (document.hidden ? pause() : play());

    fit();
    const sizes = new ResizeObserver(fit);
    sizes.observe(canvas);
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("visibilitychange", tab);
    return () => {
      pause();
      sizes.disconnect();
      window.removeEventListener("pointermove", move);
      document.removeEventListener("visibilitychange", tab);
    };
  }, []);

  return <canvas ref={ref} width={0} height={0} aria-hidden className="pointer-events-none absolute inset-0 -z-10 size-full [image-rendering:pixelated]" />;
}
