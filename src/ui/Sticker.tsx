"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { EASE, gsap, reducedMotion, T } from "./motion";

interface StickerProps {
  src: string;
  width: number;
  tilt?: number;
  /** Lift the corner on hover and let it be dragged. Landing page only. */
  peel?: boolean;
  className?: string;
  children?: ReactNode;
}

/** Die-cut art. On the landing page a corner lifts on hover, and it springs home after a drag. */
export function Sticker({ src, width, tilt = 0, peel = false, className = "", children }: StickerProps) {
  const root = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const flap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    const face = front.current;
    const back = flap.current;
    const under = shadow.current;
    if (!el || !face || !back || !under || !peel) return;

    const state = { fold: 0 };
    const paint = () => {
      const size = el.offsetWidth;
      const f = state.fold * size;
      if (f < 1) {
        face.style.clipPath = under.style.clipPath = "none";
        back.style.visibility = "hidden";
        return;
      }
      // Everything past the line x + y = c is folded back over it.
      const c = size * 2 - f;
      const kept = `polygon(0 0, ${size}px 0, ${size}px ${size - f}px, ${size - f}px ${size}px, 0 ${size}px)`;
      face.style.clipPath = kept;
      under.style.clipPath = kept;
      back.style.visibility = "visible";
      back.style.clipPath = `polygon(${size}px ${size - f}px, ${size}px ${size}px, ${size - f}px ${size}px)`;
      back.style.transform = `matrix(0, -1, -1, 0, ${c}, ${c})`;
    };
    paint();

    const fold = (to: number) => {
      if (reducedMotion()) return;
      gsap.to(state, { fold: to, duration: T.move, ease: EASE.settle, overwrite: true, onUpdate: paint });
    };
    let start: { x: number; y: number } | null = null;

    // The art stops short of its box, so the fold starts well inside it.
    const enter = () => fold(0.57);
    const leave = () => {
      if (!start) fold(0);
    };
    const down = (event: PointerEvent) => {
      event.preventDefault();
      start = { x: event.clientX, y: event.clientY };
      el.setPointerCapture(event.pointerId);
      gsap.killTweensOf(el);
    };
    const move = (event: PointerEvent) => {
      if (!start) return;
      const x = event.clientX - start.x;
      gsap.set(el, { x, y: event.clientY - start.y, rotation: tilt + gsap.utils.clamp(-14, 14, x * 0.06) });
    };
    const up = () => {
      if (!start) return;
      start = null;
      fold(0);
      gsap.to(el, { x: 0, y: 0, rotation: tilt, duration: reducedMotion() ? 0 : T.settle, ease: "back.out(1.7)" });
    };
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      gsap.killTweensOf([state, el]);
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, [peel, tilt]);

  const mask = { maskImage: `url(${src})`, WebkitMaskImage: `url(${src})` };

  return (
    <div
      ref={root}
      aria-hidden
      className={`${peel ? "sticker" : "relative"} ${className}`}
      style={{ width, height: width, transform: `rotate(${tilt}deg)` }}
    >
      <div ref={shadow} className="sticker-shadow" style={mask} />
      <div ref={front} className="relative size-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" width={520} height={520} draggable={false} className="block size-full" />
        {children}
      </div>
      {peel && (
        <div className="sticker-lift">
          <div ref={flap} className="sticker-flap" style={{ ...mask, visibility: "hidden" }} />
        </div>
      )}
    </div>
  );
}
