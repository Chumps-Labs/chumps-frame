"use client";

import { useRef } from "react";
import { BouncingFace } from "@/mascot/BouncingFace";
import { EASE, gsap, reducedMotion } from "@/ui/motion";

const FOUR = [
  "....###", //
  "...####",
  "..##.##",
  ".##..##",
  "##...##",
  "#######",
  "#######",
  ".....##",
  ".....##",
  ".....##",
];

function Four() {
  return (
    <svg data-four viewBox="0 0 7 10" shapeRendering="crispEdges" className="w-[25%] flex-none fill-ink">
      {FOUR.flatMap((row, y) => [...row].map((mark, x) => mark === "#" && <rect key={`${x}.${y}`} x={x} y={y} width="1.02" height="1.02" />))}
    </svg>
  );
}

/** A pixel 4, the mascot for a zero, and another 4. The numbers jump a little each time it lands. */
export function LostNumber() {
  const root = useRef<HTMLDivElement>(null);
  const shake = () => {
    const fours = root.current?.querySelectorAll("[data-four]");
    if (!fours || reducedMotion()) return;
    gsap.killTweensOf(fours);
    gsap.fromTo(fours, { yPercent: 0 }, { yPercent: -5, duration: 0.09, ease: EASE.settle, yoyo: true, repeat: 1 });
  };
  return (
    <div ref={root} className="mx-auto flex w-full max-w-[720px] items-end justify-between px-1">
      <Four />
      <BouncingFace onLand={shake} className="w-[34%] flex-none" />
      <Four />
    </div>
  );
}
