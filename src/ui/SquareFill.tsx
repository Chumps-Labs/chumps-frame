"use client";

import { useEffect, useRef } from "react";
import { gsap, reducedMotion, T } from "./motion";

const CELL = 8;

/** 8 px squares fill the parent button outward from where the pointer came in. */
export function SquareFill() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const context = canvas?.getContext("2d");
    if (!canvas || !host || !context) return;

    const state = { reach: 0 };
    let origin = { x: 0, y: 0 };

    const draw = () => {
      const { width, height } = canvas;
      context.clearRect(0, 0, width, height);
      if (state.reach <= 0) return;
      context.fillStyle = getComputedStyle(host).getPropertyValue("--ink") || "#111822";
      for (let y = 0; y < height; y += CELL) {
        for (let x = 0; x < width; x += CELL) {
          const uneven = (((x * 7 + y * 13) / CELL) % 5) * 5;
          if (Math.hypot(x + 4 - origin.x, y + 4 - origin.y) + uneven < state.reach) {
            context.fillRect(x, y, CELL, CELL);
          }
        }
      }
    };

    const run = (event: PointerEvent, filled: boolean) => {
      if (event.pointerType === "touch") return;
      const box = host.getBoundingClientRect();
      canvas.width = Math.ceil(box.width);
      canvas.height = Math.ceil(box.height);
      origin = { x: event.clientX - box.left, y: event.clientY - box.top };
      host.dataset.filled = String(filled);
      const full = Math.hypot(box.width, box.height) + 24;
      gsap.killTweensOf(state);
      if (reducedMotion()) {
        state.reach = filled ? full : 0;
        draw();
        return;
      }
      gsap.to(state, { reach: filled ? full : 0, duration: T.move, ease: "power1.inOut", onUpdate: draw });
    };

    const enter = (event: PointerEvent) => run(event, true);
    const leave = (event: PointerEvent) => run(event, false);
    host.addEventListener("pointerenter", enter);
    host.addEventListener("pointerleave", leave);
    return () => {
      gsap.killTweensOf(state);
      host.removeEventListener("pointerenter", enter);
      host.removeEventListener("pointerleave", leave);
    };
  }, []);

  return <canvas ref={ref} aria-hidden />;
}
