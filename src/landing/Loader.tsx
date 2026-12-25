"use client";

import { useEffect, useRef } from "react";
import { ICON_BARS } from "@/mascot/AppIcon";
import { EASE, gsap, reducedMotion, T } from "@/ui/motion";

/** Runs before the first paint, on every load of this page. Never without JavaScript or with reduced motion. */
export const LOADER_SCRIPT = `if(!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.setAttribute("data-loading","")`;

/** How long the bars wait for assets. The rest of the show takes about 1.3 s, so it all ends near 1.5 s. */
const PATIENCE = 160;
const SIZE = 128;
const BLINK = { shut: 0.05, open: 0.08 };

const imageReady = (image: HTMLImageElement | null) =>
  !image || image.complete ? Promise.resolve() : image.decode().catch(() => undefined);

/** The mascot pops up, its bars rise as things load, it blinks twice, then flies to its place in the nav. */
export function Loader() {
  const veil = useRef<HTMLDivElement>(null);
  const icon = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const cover = veil.current;
    const mark = icon.current;
    if (!cover || !mark || !root.hasAttribute("data-loading")) return;
    const done = () => root.removeAttribute("data-loading");
    if (reducedMotion()) {
      done();
      return;
    }

    let gone = false;
    const bars = mark.querySelectorAll<SVGRectElement>("[data-bar]");
    const eyes = mark.querySelectorAll<SVGCircleElement>("[data-eye]");
    gsap.set(bars, { scaleY: 0, transformOrigin: "50% 100%" });
    gsap.set(eyes, { scaleY: 0.1, transformOrigin: "50% 50%" });
    const arrive = gsap.fromTo(mark, { opacity: 1, scale: 0, rotation: -14 }, { scale: 1, rotation: 0, duration: 0.34, ease: "back.out(2)" });

    const assets = [
      document.fonts.load('700 72px "Geist"'),
      imageReady(document.querySelector('[data-loads="poster"]')),
      Promise.all([...document.querySelectorAll<HTMLImageElement>('[data-loads="tiles"] img')].map(imageReady)),
      document.fonts.load('500 16px "Geist"'),
    ];
    const limit = new Promise<void>((resolve) => window.setTimeout(resolve, PATIENCE));
    const risen = assets.map((asset, i) =>
      Promise.race([asset, limit]).then(
        () =>
          new Promise<void>((resolve) => {
            if (gone) return resolve();
            gsap.to(bars[i], { scaleY: 1, duration: T.quick, delay: 0.04 + i * 0.03, ease: EASE.character, onComplete: resolve });
          }),
      ),
    );

    let show: gsap.core.Timeline | null = null;
    void Promise.all([...risen, arrive.then()]).then(() => {
      if (gone) return;
      show = gsap.timeline({ onComplete: done });
      show.to(eyes, { scaleY: 1, duration: BLINK.open, ease: EASE.settle });
      for (const wait of [0.14, 0.08]) {
        show
          .to(eyes, { scaleY: 0.08, duration: BLINK.shut, ease: EASE.leave }, `+=${wait}`)
          .to(eyes, { scaleY: 1, duration: BLINK.open, ease: EASE.settle });
      }
      const target = document.querySelector(".nav-mark svg")?.getBoundingClientRect();
      if (target) {
        const from = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        show.to(
          mark,
          {
            x: target.left + target.width / 2 - from.x,
            y: target.top + target.height / 2 - from.y,
            scale: target.width / SIZE,
            duration: 0.42,
            ease: "power3.inOut",
          },
          "+=0.05",
        );
      }
      show.to(cover.firstElementChild, { opacity: 0, duration: T.move, ease: "none" }, target ? "-=0.26" : ">");
    });
    return () => {
      gone = true;
      show?.kill();
      gsap.killTweensOf([mark, ...bars, ...eyes]);
    };
  }, []);

  return (
    <div ref={veil} className="loader fixed inset-0 z-50 place-items-center" aria-hidden>
      <div className="absolute inset-0 bg-ground" />
      <svg ref={icon} viewBox="0 0 64 64" width={SIZE} height={SIZE} className="relative opacity-0">
        <g transform="rotate(-8 32 32)">
          <rect x="7" y="7" width="50" height="50" rx="14" fill="var(--ink)" />
          <circle data-eye cx="22.4" cy="25" r="5" fill="none" stroke="#fff" strokeWidth="3.4" />
          <circle data-eye cx="41.6" cy="25" r="5" fill="none" stroke="#fff" strokeWidth="3.4" />
          {ICON_BARS.map((bar) => (
            <rect data-bar key={bar.x} x={bar.x} y={48 - bar.h} width="4.6" height={bar.h} rx="1.5" fill="#fff" />
          ))}
        </g>
      </svg>
    </div>
  );
}
