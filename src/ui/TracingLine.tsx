"use client";

import { useEffect, useRef } from "react";
import { gsap, reducedMotion, T } from "./motion";

/**
 * A 2 px blue line that runs once around the parent when it takes focus, and
 * keeps circling only while work is happening.
 */
export function TracingLine({ working = false }: { working?: boolean }) {
  const ref = useRef<SVGRectElement>(null);
  const busy = useRef(working);

  useEffect(() => {
    const line = ref.current;
    const host = line?.ownerSVGElement?.parentElement;
    if (!line || !host) return;
    busy.current = working;
    const state = { drawn: 0 };

    const show = (drawn: number) => {
      line.setAttribute("stroke-dasharray", drawn >= 1 ? "none" : `${drawn} 2`);
      line.style.opacity = drawn > 0 ? "1" : "0";
    };

    if (working) {
      line.style.opacity = "1";
      if (reducedMotion()) {
        line.setAttribute("stroke-dasharray", "none");
        return;
      }
      line.setAttribute("stroke-dasharray", "0.2 0.8");
      const loop = gsap.fromTo(
        line,
        { attr: { "stroke-dashoffset": 0 } },
        { attr: { "stroke-dashoffset": -1 }, duration: T.settle * 5, ease: "none", repeat: -1 },
      );
      return () => {
        loop.kill();
        line.setAttribute("stroke-dashoffset", "0");
      };
    }

    show(host.contains(document.activeElement) ? 1 : 0);
    const enter = (event: FocusEvent) => {
      if (host.contains(event.relatedTarget as Node | null)) return;
      gsap.killTweensOf(state);
      if (reducedMotion()) return show(1);
      state.drawn = 0;
      gsap.to(state, { drawn: 1, duration: T.settle, ease: "power2.inOut", onUpdate: () => show(state.drawn) });
    };
    const leave = (event: FocusEvent) => {
      if (host.contains(event.relatedTarget as Node | null)) return;
      gsap.killTweensOf(state);
      show(0);
    };
    host.addEventListener("focusin", enter);
    host.addEventListener("focusout", leave);
    return () => {
      gsap.killTweensOf(state);
      host.removeEventListener("focusin", enter);
      host.removeEventListener("focusout", leave);
    };
  }, [working]);

  return (
    <svg className="trace" aria-hidden>
      <rect ref={ref} pathLength={1} style={{ opacity: 0 }} />
    </svg>
  );
}
