"use client";

import { useEffect, useRef } from "react";
import { gsap, reducedMotion } from "./motion";

const CELL = 6;
/** How far behind the leading edge the second tone still shows. */
const FRONT = 18;

/**
 * Small squares fill the parent button outward from where the pointer came in.
 * Colours come from the button: --fill, and --front for the leading edge and specks.
 */
export function SquareFill() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const context = canvas?.getContext("2d");
    if (!canvas || !host || !context) return;

    const state = { reach: 0 };
    let origin = { x: 0, y: 0 };
    let fill = "";
    let front = "";

    const draw = () => {
      const { width, height } = canvas;
      context.clearRect(0, 0, width, height);
      if (state.reach <= 0) return;
      for (let y = 0; y < height; y += CELL) {
        for (let x = 0; x < width; x += CELL) {
          const seed = (x * 7 + y * 13) / CELL;
          const far = Math.hypot(x + CELL / 2 - origin.x, y + CELL / 2 - origin.y) + (seed % 5) * 5;
          if (far >= state.reach) continue;
          context.fillStyle = front && (far > state.reach - FRONT || seed % 11 === 0) ? front : fill;
          context.fillRect(x, y, CELL, CELL);
        }
      }
    };

    const run = (event: PointerEvent, filled: boolean) => {
      if (event.pointerType === "touch") return;
      if (filled && host.matches(":disabled")) return;
      const box = host.getBoundingClientRect();
      canvas.width = Math.ceil(box.width);
      canvas.height = Math.ceil(box.height);
      origin = { x: event.clientX - box.left, y: event.clientY - box.top };
      const colours = getComputedStyle(host);
      fill = colours.getPropertyValue("--fill").trim();
      front = colours.getPropertyValue("--front").trim();
      host.dataset.filled = String(filled);
      const full = Math.hypot(box.width, box.height) + 20 + FRONT;
      gsap.killTweensOf(state);
      if (reducedMotion()) {
        state.reach = filled ? full : 0;
        draw();
        return;
      }
      // The light fill has no second tone. It is a little slower, so it reads as calm.
      gsap.to(state, { reach: filled ? full : 0, duration: front ? 0.32 : 0.44, ease: "power1.inOut", onUpdate: draw });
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

  return <canvas ref={ref} width={0} height={0} aria-hidden />;
}
