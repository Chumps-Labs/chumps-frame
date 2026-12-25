"use client";

import { useEffect, useRef } from "react";
import { ICON_BARS } from "@/mascot/AppIcon";
import { EASE, gsap, reducedMotion, T } from "@/ui/motion";

/** Runs before the first paint. The loader shows once per session, and never without JavaScript. */
export const LOADER_SCRIPT = `try{if(!sessionStorage.getItem("chumps-seen")){sessionStorage.setItem("chumps-seen","1");document.documentElement.setAttribute("data-loading",Math.round(performance.now()))}}catch(e){}`;

/** How long after it appears the loader still waits for assets. The rest takes about 0.9 s, so it ends inside 1.5 s. */
const PATIENCE = 520;
const SIZE = 112;

const imageReady = (image: HTMLImageElement | null) =>
  !image || image.complete ? Promise.resolve() : image.decode().catch(() => undefined);

/** Four things load, four bars rise. Then the eyes open and the icon flies to its place in the nav. */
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
    gsap.set(eyes, { scaleY: 0.12, transformOrigin: "50% 50%" });

    const assets = [
      document.fonts.load('700 72px "Geist"'),
      imageReady(document.querySelector('[data-loads="poster"]')),
      Promise.all([...document.querySelectorAll<HTMLImageElement>('[data-loads="tiles"] img')].map(imageReady)),
      document.fonts.load('500 16px "Geist"'),
    ];
    const shown = performance.now() - Number(root.getAttribute("data-loading"));
    const limit = new Promise<void>((resolve) => window.setTimeout(resolve, Math.max(0, PATIENCE - shown)));
    const risen = assets.map((asset, i) =>
      Promise.race([asset, limit]).then(
        () =>
          new Promise<void>((resolve) => {
            if (gone) return resolve();
            gsap.to(bars[i], { scaleY: 1, duration: T.quick, delay: i * 0.05, ease: EASE.character, onComplete: resolve });
          }),
      ),
    );

    void Promise.all(risen).then(() => {
      if (gone) return;
      const target = document.querySelector(".nav-mark svg")?.getBoundingClientRect();
      const from = mark.getBoundingClientRect();
      const fly = gsap.timeline({ onComplete: done }).to(eyes, { scaleY: 1, duration: T.tap, ease: EASE.settle });
      if (target) {
        fly.to(mark, {
          x: target.left + target.width / 2 - (from.left + from.width / 2),
          y: target.top + target.height / 2 - (from.top + from.height / 2),
          scale: target.width / from.width,
          duration: T.settle,
          ease: "power3.inOut",
        });
      }
      fly.to(cover.firstElementChild, { opacity: 0, duration: T.quick, ease: "none" }, target ? "-=0.2" : ">");
    });
    return () => {
      gone = true;
      gsap.killTweensOf([mark, ...bars, ...eyes]);
    };
  }, []);

  return (
    <div ref={veil} className="loader fixed inset-0 z-50 place-items-center" aria-hidden>
      <div className="absolute inset-0 bg-ground" />
      <svg ref={icon} viewBox="0 0 64 64" width={SIZE} height={SIZE} className="relative">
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
