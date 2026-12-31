"use client";

import { useEffect, useRef } from "react";
import { reducedMotion } from "@/ui/motion";
import type { Night } from "./night";

/** One square of the scene, in CSS px. */
const CELL = 4;
/** Few frames on purpose: the fire should jump from square to square. */
const FRAME_MS = 1000 / 15;
/** After this long without a pointer, the eyes go back to the fire. */
const FORGET_MS = 5000;

export function NightScene() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const c = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !host || !c) return;
    const calm = reducedMotion();
    let night: Night | null = null;
    let image: ImageData | null = null;
    let frame = 0;
    let last = 0;
    let visible = false;
    let pointer: { x: number; y: number; at: number } | null = null;

    const draw = (now: number) => {
      if (!night || !image) return;
      let look = null;
      if (pointer && now - pointer.at < FORGET_MS) {
        const box = canvas.getBoundingClientRect();
        look = { x: (pointer.x - box.left) / CELL, y: (pointer.y - box.top) / CELL };
      }
      night.step(calm ? 1 : now / 1000, look);
      c.putImageData(image, 0, 0);
    };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < FRAME_MS - 4) return;
      last = now;
      draw(now);
    };
    const play = () => {
      if (!calm && !frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const pause = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    let paintNight: typeof import("./night").paintNight | null = null;
    const fit = () => {
      if (!paintNight) return;
      const cols = Math.ceil(host.clientWidth / CELL);
      const rows = Math.ceil(host.clientHeight / CELL);
      if (!cols || !rows || (cols === canvas.width && rows === canvas.height)) return;
      canvas.width = cols;
      canvas.height = rows;
      canvas.style.width = `${cols * CELL}px`;
      canvas.style.height = `${rows * CELL}px`;
      image = c.createImageData(cols, rows);
      night = paintNight(new Uint32Array(image.data.buffer), cols, rows);
      draw(performance.now());
    };
    const move = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY, at: performance.now() };
      if (calm && visible) draw(pointer.at);
    };
    const tab = () => (document.hidden ? pause() : play());

    // Painting the whole camp takes a moment, so it waits until someone scrolls towards it.
    const sizes = new ResizeObserver(fit);
    const coming = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        coming.disconnect();
        void import("./night").then((m) => {
          paintNight = m.paintNight;
          sizes.observe(host);
        });
      },
      { rootMargin: "900px" },
    );
    coming.observe(host);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) play();
      else pause();
    });
    seen.observe(canvas);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", move, { passive: true });
    document.addEventListener("visibilitychange", tab);
    return () => {
      pause();
      sizes.disconnect();
      coming.disconnect();
      seen.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", move);
      document.removeEventListener("visibilitychange", tab);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      width={0}
      height={0}
      role="img"
      aria-label="A winter night in pixels. A small blue furry character squats by a campfire, warming their hands."
      className="pointer-events-none absolute top-0 left-0 -z-10 max-w-none [image-rendering:pixelated]"
    />
  );
}
