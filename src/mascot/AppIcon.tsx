"use client";

import { useEffect, useRef } from "react";
import { EASE, gsap, reducedMotion, T } from "@/ui/motion";

interface AppIconProps {
  size?: number;
  /** Bars bounce while a film renders. */
  working?: boolean;
  className?: string;
}

export const ICON_BARS = [
  { x: 18, h: 5 },
  { x: 25.8, h: 12.5 },
  { x: 33.6, h: 9 },
  { x: 41.4, h: 5 },
];

/** The app icon. Its eyes follow the pointer and blink. */
export function AppIcon({ size = 36, working = false, className = "" }: AppIconProps) {
  const svg = useRef<SVGSVGElement>(null);
  const eyes = useRef<SVGGElement>(null);
  const bars = useRef<SVGGElement>(null);

  useEffect(() => {
    const root = svg.current;
    const pair = eyes.current;
    if (!root || !pair || reducedMotion()) return;
    const x = gsap.quickTo(pair, "x", { duration: T.move, ease: EASE.settle });
    const y = gsap.quickTo(pair, "y", { duration: T.move, ease: EASE.settle });
    const follow = (event: PointerEvent) => {
      const box = root.getBoundingClientRect();
      const dx = event.clientX - box.left - box.width / 2;
      const dy = event.clientY - box.top - box.height / 2;
      const far = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, far / 160) * 3.2;
      x((dx / far) * reach);
      y((dy / far) * reach);
    };
    let timer = 0;
    const blink = () => {
      gsap.to(pair.children, {
        scaleY: 0.1,
        transformOrigin: "50% 50%",
        duration: T.tap,
        yoyo: true,
        repeat: 1,
        ease: EASE.leave,
      });
      timer = window.setTimeout(blink, 2800 + Math.random() * 3600);
    };
    timer = window.setTimeout(blink, 2400);
    window.addEventListener("pointermove", follow, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", follow);
      gsap.killTweensOf([pair, ...pair.children]);
    };
  }, []);

  useEffect(() => {
    const group = bars.current;
    if (!group || !working || reducedMotion()) return;
    const bounce = gsap.fromTo(
      group.children,
      { scaleY: 0.55, transformOrigin: "50% 100%" },
      { scaleY: 1.5, duration: T.move, ease: "sine.inOut", yoyo: true, repeat: -1, stagger: 0.08 },
    );
    return () => {
      bounce.kill();
      gsap.set(group.children, { scaleY: 1 });
    };
  }, [working]);

  return (
    <svg ref={svg} viewBox="0 0 64 64" width={size} height={size} aria-hidden className={`flex-none ${className}`}>
      <g transform="rotate(-8 32 32)">
        <rect x="7" y="7" width="50" height="50" rx="14" fill="var(--ink)" />
        <g ref={eyes}>
          <circle cx="22.4" cy="25" r="5" fill="none" stroke="#fff" strokeWidth="3.4" />
          <circle cx="41.6" cy="25" r="5" fill="none" stroke="#fff" strokeWidth="3.4" />
        </g>
        <g ref={bars} fill="#fff">
          {ICON_BARS.map((bar) => (
            <rect key={bar.x} x={bar.x} y={48 - bar.h} width="4.6" height={bar.h} rx="1.5" />
          ))}
        </g>
      </g>
    </svg>
  );
}
