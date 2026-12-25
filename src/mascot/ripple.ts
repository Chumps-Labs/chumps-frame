import type { HouseStyleId } from "@/presets/styles";

/** One square of the ripple, in CSS px. */
const CELL = 11;
const SECONDS = 1.15;
/** Width of the wave front, in squares. */
const BAND = 5;

const SPARK: Record<HouseStyleId, string> = {
  draw: "#111822",
  sew: "#3459e8",
  print: "#ff6a2b",
  build: "#f5b02e",
  pour: "#5fdcae",
  machine: "#9aa4b4",
};

const scatter = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

const sheet = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

/**
 * Changes one picture into another with a ring of pixels. The old picture is kept as a snapshot;
 * the new one is read live from `view`, so it keeps moving inside the ring.
 */
export function createRipple(view: HTMLCanvasElement, over: HTMLCanvasElement) {
  const c = over.getContext("2d");
  let old: HTMLCanvasElement | null = null;
  let small: HTMLCanvasElement | null = null;
  let wave: { from: number; x: number; y: number; cell: number; far: number; colour: string } | null = null;

  const stop = () => {
    wave = null;
    old = small = null;
    over.width = over.height = 0;
    view.style.opacity = "";
  };

  return {
    stop,
    /** Call right after a frame of the old picture was drawn. Places are in CSS px. */
    start(x: number, y: number, cssWidth: number, id: HouseStyleId) {
      const { width, height } = view;
      if (!c || !width || !height) return;
      const scale = width / cssWidth;
      const cell = Math.max(4, Math.round(CELL * scale));
      old = sheet(width, height);
      old.getContext("2d")?.drawImage(view, 0, 0);
      small = sheet(Math.ceil(width / cell), Math.ceil(height / cell));
      over.width = width;
      over.height = height;
      c.drawImage(old, 0, 0);
      view.style.opacity = "0";
      const [px, py] = [x * scale, y * scale];
      const far = Math.max(...[0, width].flatMap((cx) => [0, height].map((cy) => Math.hypot(cx - px, cy - py))));
      wave = { from: performance.now(), x: px, y: py, cell, far, colour: SPARK[id] };
    },
    /** Call right after each frame of the new picture, in the same animation frame. */
    paint(now: number) {
      if (!wave || !c || !old || !small) return;
      const { width, height } = over;
      const along = Math.max(0, now - wave.from) / 1000 / SECONDS;
      // The canvas was resized mid-way, or the wave has passed the last corner.
      if (along >= 1 || width !== view.width || height !== view.height) {
        stop();
        return;
      }
      const { cell, x, y } = wave;
      const band = BAND * cell;
      const outer = (1 - (1 - along) ** 1.15) * (wave.far + band);
      const inner = Math.max(0, outer - band);

      // One strip per row of squares is enough to describe a stepped circle.
      const disc = (radius: number) => {
        const path = new Path2D();
        for (let top = 0; top < height; top += cell) {
          const dy = top + cell / 2 - y;
          if (Math.abs(dy) >= radius) continue;
          const half = Math.sqrt(radius * radius - dy * dy);
          const left = Math.floor((x - half) / cell) * cell;
          path.rect(left, top, Math.ceil((x + half) / cell) * cell - left, cell);
        }
        return path;
      };

      c.clearRect(0, 0, width, height);
      c.drawImage(old, 0, 0);

      // The wave front shows the new picture in large squares.
      const s = small.getContext("2d");
      if (s) {
        s.clearRect(0, 0, small.width, small.height);
        s.drawImage(view, 0, 0, width / cell, height / cell);
      }
      c.save();
      c.clip(disc(outer));
      c.clearRect(0, 0, width, height);
      c.imageSmoothingEnabled = false;
      c.drawImage(small, 0, 0, small.width * cell, small.height * cell);
      c.restore();

      // Behind it the new picture is sharp.
      c.save();
      c.clip(disc(inner));
      c.clearRect(0, 0, width, height);
      c.drawImage(view, 0, 0);
      c.restore();

      // Loose squares ride on the front and thin out toward the edge.
      c.fillStyle = wave.colour;
      const fade = Math.min(1, (1 - along) * 1.6);
      const steps = Math.min(260, Math.ceil((Math.PI * 2 * outer) / cell));
      for (let i = 0; i < steps; i++) {
        const turn = (i / steps) * Math.PI * 2;
        const chance = scatter(i, Math.floor(along * 24));
        if (chance > 0.42) continue;
        const reach = outer - scatter(i, 7) * band * 1.3;
        const left = Math.floor((x + Math.cos(turn) * reach) / cell) * cell;
        const top = Math.floor((y + Math.sin(turn) * reach) / cell) * cell;
        c.globalAlpha = fade * (0.45 + chance);
        c.fillRect(left, top, cell, cell);
      }
      c.globalAlpha = 1;
    },
  };
}
