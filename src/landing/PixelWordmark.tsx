"use client";

import { useEffect, useRef } from "react";
import { reducedMotion } from "@/ui/motion";
import { useNear } from "@/ui/useNear";

/** Nine rows per letter: two for ascenders, five for the body, two for descenders. */
const LETTERS: Record<string, string[]> = {
  c: ["", "", ".####", "#....", "#....", "#....", ".####"],
  h: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "#...#"],
  u: ["", "", "#...#", "#...#", "#...#", "#...#", ".####"],
  m: ["", "", "######.", "#..#..#", "#..#..#", "#..#..#", "#..#..#"],
  p: ["", "", "####.", "#...#", "#...#", "#...#", "####.", "#....", "#...."],
  s: ["", "", ".####", "#....", ".###.", "....#", "####."],
  o: ["", "", ".###.", "#...#", "#...#", "#...#", ".###."],
  t: ["", ".#..", "####", ".#..", ".#..", ".#..", "..##"],
  i: ["#", ".", "#", "#", "#", "#", "#"],
  n: ["", "", "####.", "#...#", "#...#", "#...#", "#...#"],
};
const ROWS = 9;

function cellsOf(word: string): { cells: [number, number][]; columns: number } {
  const cells: [number, number][] = [];
  let x = 0;
  for (const letter of word) {
    const rows = LETTERS[letter];
    const width = Math.max(...rows.map((row) => row.length));
    rows.forEach((row, y) => [...row].forEach((mark, i) => mark === "#" && cells.push([x + i, y])));
    x += width + 1;
  }
  return { cells, columns: x - 1 };
}

interface Square {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** "chumps motion" built from squares that scatter from the pointer and come back. */
export function PixelWordmark() {
  const ref = useRef<HTMLCanvasElement>(null);
  const near = useNear(ref);

  useEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext("2d");
    if (!canvas || !c || !near) return;
    let squares: Square[] = [];
    let size = 8;
    let ratio = 1;
    let frame = 0;
    let pointer: { x: number; y: number } | null = null;

    const draw = () => {
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = "#ffffff";
      const side = size - Math.max(1, size * 0.12);
      for (const s of squares) c.fillRect(s.x, s.y, side, side);
    };

    const build = () => {
      const width = canvas.clientWidth;
      if (!width) return;
      const lines = width < 720 ? ["chumps", "motion"] : ["chumps motion"];
      const words = lines.map((text) => {
        const parts = text.split(" ").map(cellsOf);
        const cells: [number, number][] = [];
        let columns = 0;
        parts.forEach((part, i) => {
          const from = i ? columns + 4 : 0;
          part.cells.forEach(([x, y]) => cells.push([x + from, y]));
          columns = from + part.columns;
        });
        return { cells, columns };
      });
      const cell = width / Math.max(...words.map((w) => w.columns));
      // Two squares per cell on large screens keeps each one near 8 px.
      const split = cell > 11 ? 2 : 1;
      size = cell / split;
      const height = cell * ROWS * lines.length;
      ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.style.height = `${height}px`;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      squares = words.flatMap((word, line) =>
        word.cells.flatMap(([x, y]) =>
          Array.from({ length: split * split }, (_, k) => {
            const homeX = x * cell + (k % split) * size;
            const homeY = (y + line * ROWS) * cell + Math.floor(k / split) * size;
            return { homeX, homeY, x: homeX, y: homeY, vx: 0, vy: 0 };
          }),
        ),
      );
      draw();
    };

    const tick = () => {
      const reach = Math.max(56, size * 9);
      let moving = Boolean(pointer);
      for (const s of squares) {
        if (pointer) {
          const dx = s.x + size / 2 - pointer.x;
          const dy = s.y + size / 2 - pointer.y;
          const far = Math.hypot(dx, dy) || 1;
          if (far < reach) {
            const push = (1 - far / reach) ** 2 * 7;
            s.vx += (dx / far) * push;
            s.vy += (dy / far) * push;
          }
        }
        s.vx = (s.vx + (s.homeX - s.x) * 0.055) * 0.84;
        s.vy = (s.vy + (s.homeY - s.y) * 0.055) * 0.84;
        s.x += s.vx;
        s.y += s.vy;
        if (Math.abs(s.vx) + Math.abs(s.vy) > 0.04) moving = true;
      }
      draw();
      frame = moving ? requestAnimationFrame(tick) : 0;
    };

    const move = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const leave = () => {
      pointer = null;
    };
    build();
    const sizes = new ResizeObserver(build);
    sizes.observe(canvas);
    if (!reducedMotion()) {
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerleave", leave);
      canvas.addEventListener("pointercancel", leave);
    }
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("pointercancel", leave);
    };
  }, [near]);

  return <canvas ref={ref} role="img" aria-label="chumps motion" className="block w-full" style={{ touchAction: "pan-y" }} />;
}
