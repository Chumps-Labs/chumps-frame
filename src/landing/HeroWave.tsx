"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { BAND, CELL, discStrips, isOver, reachOf, type Wave } from "@/mascot/wave";
import type { HouseStyleId } from "@/presets/styles";

const SPARK: Record<HouseStyleId, string> = {
  draw: "#111822",
  sew: "#3459e8",
  print: "#ff6a2b",
  build: "#f5b02e",
  pour: "#3fcf9f",
  machine: "#8c97a8",
};

const scatter = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/** Squares running across the whole hero. Behind them the heading changes from its old look to the new one. */
export function HeroWave({ wave, hero, onDone }: { wave: Wave; hero: RefObject<HTMLElement | null>; onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);

  // Before paint, so the new heading is never seen ahead of the wave.
  useLayoutEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext("2d");
    const now = hero.current?.querySelector<HTMLElement>('[data-layer="now"]');
    const before = hero.current?.querySelector<HTMLElement>('[data-layer="before"]');
    if (!canvas || !c || !now || !before) return;

    // One canvas pixel is one square. The browser scales it up.
    const box = canvas.getBoundingClientRect();
    const cols = (canvas.width = Math.ceil(box.width / CELL));
    const rows = (canvas.height = Math.ceil(box.height / CELL));
    canvas.style.width = `${cols * CELL}px`;
    canvas.style.height = `${rows * CELL}px`;
    const x = (wave.x - box.left) / CELL;
    const y = (wave.y - box.top) / CELL;

    // The heading uses the same squares, with room around it for tall and wide letters.
    const words = now.getBoundingClientRect();
    const room = CELL * 6;
    const shift = { x: words.left - box.left, y: words.top - box.top };
    const tall = shift.y + words.height + room;
    const edge = `M${-room} ${-room}H${words.width + room * 4}V${words.height + room}H${-room}Z`;

    let frame = 0;
    const draw = (time: number) => {
      const outer = reachOf(wave, time);
      const disc = discStrips(wave.x - box.left, wave.y - box.top, Math.max(0, outer - (BAND * CELL) / 2), CELL, tall)
        .map(([left, top, wide]) => `M${left - shift.x} ${top - shift.y}h${wide}v${CELL}h${-wide}z`)
        .join("");
      now.style.clipPath = `path("${disc || "M0 0"}")`;
      before.style.clipPath = `path(evenodd, "${edge}${disc}")`;

      c.clearRect(0, 0, cols, rows);
      c.fillStyle = SPARK[wave.id];
      const reach = outer / CELL;
      const fade = Math.min(1, Math.max(0.25, 1.25 - outer / wave.far));
      const step = Math.floor(outer / (CELL * 2));
      for (let row = 0; row < rows; row++) {
        const dy = row + 0.5 - y;
        if (Math.abs(dy) > reach) continue;
        const half = Math.sqrt(reach * reach - dy * dy);
        const gap = Math.sqrt(Math.max(0, (reach - BAND) ** 2 - dy * dy)) * (reach > BAND ? 1 : 0);
        for (const [from, to] of [[x - half, x - gap], [x + gap, x + half]]) {
          for (let col = Math.max(0, Math.floor(from)); col < Math.min(cols, to); col++) {
            // Dense at the front, thinning out behind it.
            const depth = (reach - Math.hypot(col + 0.5 - x, dy)) / BAND;
            const chance = scatter(col + step * 3, row);
            if (depth < 0 || chance > 0.5 * (1 - depth)) continue;
            c.globalAlpha = fade * (0.35 + chance);
            c.fillRect(col, row, 1, 1);
          }
        }
      }
    };
    const clear = () => {
      now.style.clipPath = "";
      before.style.clipPath = "";
    };
    const tick = (time: number) => {
      if (isOver(wave, time)) {
        onDone();
        return;
      }
      draw(time);
      frame = requestAnimationFrame(tick);
    };
    draw(performance.now());
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      clear();
    };
  }, [wave, hero, onDone]);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-screen -translate-x-1/2 overflow-hidden">
      <canvas ref={ref} width={0} height={0} className="block size-full [image-rendering:pixelated]" />
    </div>
  );
}
