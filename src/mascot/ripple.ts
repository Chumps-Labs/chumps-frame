import { BAND, CELL, discStrips, reachOf, type Wave } from "./wave";

const sheet = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

/**
 * Changes one picture into another as a wave passes over it. The old picture is kept as a snapshot;
 * the new one is read live from `view`, so it keeps moving inside the ring.
 */
export function createRipple(view: HTMLCanvasElement, over: HTMLCanvasElement) {
  const c = over.getContext("2d");
  let old: HTMLCanvasElement | null = null;
  let small: HTMLCanvasElement | null = null;
  let run: { wave: Wave; x: number; y: number; scale: number; cell: number; far: number } | null = null;

  const stop = () => {
    run = null;
    old = small = null;
    over.width = over.height = 0;
    view.style.opacity = "";
  };

  return {
    stop,
    /** Call right after a frame of the old picture was drawn. */
    start(wave: Wave) {
      const { width, height } = view;
      const box = view.getBoundingClientRect();
      if (!c || !width || !height || !box.width) return;
      const scale = width / box.width;
      const cell = Math.max(4, Math.round(CELL * scale));
      old = sheet(width, height);
      old.getContext("2d")?.drawImage(view, 0, 0);
      small = sheet(Math.ceil(width / cell), Math.ceil(height / cell));
      over.width = width;
      over.height = height;
      c.drawImage(old, 0, 0);
      view.style.opacity = "0";
      const x = (wave.x - box.left) * scale;
      const y = (wave.y - box.top) * scale;
      const far = Math.max(...[0, width].flatMap((cx) => [0, height].map((cy) => Math.hypot(cx - x, cy - y))));
      run = { wave, x, y, scale, cell, far };
    },
    /** Call right after each frame of the new picture, in the same animation frame. */
    paint(now: number) {
      if (!run || !c || !old || !small) return;
      const { width, height } = over;
      const { cell, x, y } = run;
      const outer = reachOf(run.wave, now) * run.scale;
      const inner = outer - BAND * cell;
      // The wave has left this canvas, or the canvas was resized mid-way.
      if (inner > run.far || width !== view.width || height !== view.height) {
        stop();
        return;
      }
      const disc = (radius: number) => {
        const path = new Path2D();
        for (const [left, top, wide] of discStrips(x, y, radius, cell, height)) path.rect(left, top, wide, cell);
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
      if (inner <= 0) return;
      c.save();
      c.clip(disc(inner));
      c.clearRect(0, 0, width, height);
      c.drawImage(view, 0, 0);
      c.restore();
    },
  };
}
