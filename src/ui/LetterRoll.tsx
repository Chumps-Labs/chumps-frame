"use client";

import { useEffect, useRef } from "react";
import { EASE, gsap, reducedMotion, T } from "./motion";

/** Each letter rolls up and its copy rolls in, 20 ms apart. Plays when the parent link is hovered. */
export function LetterRoll({ children }: { children: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = ref.current;
    const host = root?.closest("a, button");
    if (!root || !host) return;
    const first = root.querySelectorAll("i:first-child");
    const second = root.querySelectorAll("i:last-child");
    let roll: gsap.core.Timeline | null = null;

    const play = () => {
      if (reducedMotion() || roll?.isActive()) return;
      roll = gsap
        .timeline()
        .fromTo(first, { yPercent: 0 }, { yPercent: -100, duration: T.move, ease: EASE.cut, stagger: 0.02 }, 0)
        .fromTo(second, { yPercent: 100, y: 0 }, { yPercent: 0, duration: T.move, ease: EASE.cut, stagger: 0.02 }, 0)
        .set(first, { yPercent: 0 })
        .set(second, { yPercent: 100 });
    };
    host.addEventListener("pointerenter", play);
    return () => {
      host.removeEventListener("pointerenter", play);
      roll?.kill();
    };
  }, []);

  return (
    <>
      <span className="sr-only">{children}</span>
      <span ref={ref} className="roll" aria-hidden>
        {[...children].map((letter, i) => (
          <span key={i}>
            <i>{letter}</i>
            <i>{letter}</i>
          </span>
        ))}
      </span>
    </>
  );
}
