"use client";

import { useEffect, useRef, useState } from "react";
import { EASE, gsap, reducedMotion, T } from "@/ui/motion";
import { lookName, nextLook, type Look } from "./looks";
import type { MascotScene } from "./MascotScene";
import { createRipple } from "./ripple";
import type { Wave } from "./wave";
import { tap } from "@/ui/sound";
import { heroArt, heroSmall } from "./posters";

const BEST_RATIO = { full: 1.75, light: 1.5 };
/** Untouched for this long, in ms, it only breathes. Half the frames are enough for that. */
const RESTING = 4000;

/** Phones and small machines get a scene with less in it. It looks the same at their size. */
const isLight = () =>
  window.matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency || 8) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4;

/** The typeface the hero heading wears in each style. */
const HEADING_FACE: Record<Look, string> = {
  draw: "Film Hand",
  fur: "Film Slab",
  sew: "Pixelify Sans",
  print: "Film Condensed",
  build: "Film Serif",
  pour: "Film Goo",
  machine: "Film Panel",
};
const headingFont = (id: Look) => document.fonts.load(`40px "${HEADING_FACE[id]}"`).catch(() => []);

/** Two taps this close in time and place change the style. */
const DOUBLE = { ms: 380, px: 28 };

/** Extra canvas around the mascot, so a hard turn or a stretched spring is never cut off. The same sum is in `.mascot-canvas`. */
const bleedFor = (el: HTMLElement) => Math.min(150, el.clientHeight * 0.24);

const idle = () =>
  new Promise<void>((resolve) => {
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(() => resolve(), { timeout: 1500 });
    else window.setTimeout(resolve, 200);
  });

/** The loader goes first. Building the scene at the same time would make it stutter. */
const loaderGone = () =>
  new Promise<void>((resolve) => {
    const root = document.documentElement;
    if (!root.hasAttribute("data-loading")) return resolve();
    const done = () => {
      watch.disconnect();
      window.clearTimeout(limit);
      resolve();
    };
    const watch = new MutationObserver(() => {
      if (!root.hasAttribute("data-loading")) done();
    });
    const limit = window.setTimeout(done, 3000);
    watch.observe(root, { attributes: true, attributeFilter: ["data-loading"] });
  });

interface MascotProps {
  style: Look;
  /** Asked for another style, by a double tap or the keyboard. */
  onNext: () => void;
  /** The change starts now. Without a wave it happens at once. */
  onWave: (id: Look, wave: Wave | null) => void;
  className?: string;
}

/** A wave from a point in the mascot's place that crosses the whole section around it. */
function waveFrom(el: HTMLElement, from: { x: number; y: number } | null, id: Look): Wave {
  const box = el.getBoundingClientRect();
  const around = (el.closest("section") ?? el).getBoundingClientRect();
  const x = box.left + (from?.x ?? box.width / 2);
  const y = box.top + (from?.y ?? box.height / 2);
  const corners = [0, window.innerWidth].flatMap((cx) => [around.top, around.bottom].map((cy) => Math.hypot(cx - x, cy - y)));
  return { id, x, y, far: Math.max(...corners), from: performance.now() };
}

/** The hero creature. A still render shows first; the live scene takes its place once it can run well. */
export function Mascot({ style, onNext, onWave, className = "" }: MascotProps) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const wave = useRef<HTMLCanvasElement>(null);
  const poster = useRef<HTMLImageElement>(null);
  const scene = useRef<MascotScene | null>(null);
  const wanted = useRef(style);
  /** Swaps the live suit behind the ripple. Set while the scene is running. */
  const morph = useRef<((id: Look) => void) | null>(null);
  /** Where the ripple starts, in px from the top left of the mascot's place. */
  const origin = useRef<{ x: number; y: number } | null>(null);
  const announce = useRef(onWave);
  useEffect(() => {
    announce.current = onWave;
  });
  const lastTap = useRef({ at: 0, x: 0, y: 0 });
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = host.current;
    const view = canvas.current;
    const over = wave.current;
    if (!el || !view || !over) return;
    const undo: (() => void)[] = [];
    let gone = false;

    const begin = async () => {
      await loaderGone();
      await idle();
      const { MascotScene } = await import("./MascotScene");
      if (gone) return;
      const light = isLight();
      const lab = await MascotScene.create({ canvas: view, style: wanted.current, light }, idle);
      if (gone) {
        lab.dispose();
        return;
      }
      if (wanted.current !== lab.look) lab.setStyle(wanted.current);
      scene.current = lab;
      let ratio = Math.min(BEST_RATIO[light ? "light" : "full"], Math.max(window.devicePixelRatio || 1, 1.5));
      const sharpest = ratio;
      /** Average frame time before the last cut in pixels, and whether cutting turned out to be useless. */
      let slowest = 0;
      let capped = false;
      const calm = reducedMotion();
      const fit = () => {
        const bleed = bleedFor(el);
        lab.resize(el.clientWidth, el.clientHeight, ratio, bleed);
        if (calm) lab.still();
      };
      fit();
      const sizes = new ResizeObserver(fit);
      sizes.observe(el);
      const quit = () => {
        scene.current = null;
        morph.current = null;
        setLive(false);
      };
      undo.push(() => sizes.disconnect(), () => lab.dispose());
      view.addEventListener("webglcontextlost", quit);
      undo.push(() => view.removeEventListener("webglcontextlost", quit));
      if (calm) {
        setLive(true);
        return;
      }

      const ripple = createRipple(view, over);
      undo.push(() => ripple.stop());
      morph.current = (id) => {
        // The first visit to a suit compiles it. Wait for that, so the ripple never stutters.
        void Promise.all([lab.warm(id), headingFont(id)]).then(() => {
          if (gone || wanted.current !== id || !scene.current) return;
          lab.frame(0);
          const wave = waveFrom(el, origin.current, id);
          ripple.start(wave);
          announce.current(id, wave);
          lab.setStyle(id, true);
          tap("ripple");
          void prepare(id);
        });
      };

      let frame = 0;
      let last = 0;
      let drawn = 0;
      let slow = 0;
      let visible = true;
      let touched = performance.now();
      const pause = () => {
        cancelAnimationFrame(frame);
        frame = 0;
      };
      const tick = (now: number) => {
        frame = requestAnimationFrame(tick);
        const resting = drawn > 60 && now - touched > RESTING;
        if (resting && now - last < 30) return;
        aim();
        const ms = last ? now - last : 16;
        last = now;
        lab.frame(ms / 1000);
        ripple.paint(now);
        if (++drawn === 2) setLive(true);
        // A machine that cannot keep up gets the still image back, after a few bad frames at most.
        if (drawn > 2 && drawn < 60) {
          slow += ms > 240 ? 3 : ms > 90 ? 1 : 0;
          if (slow > 5) {
            pause();
            quit();
            return;
          }
        }
        const average = resting ? 0 : lab.measure(ms);
        if (average > 20 && !capped) {
          // No faster with fewer pixels: the screen itself is slow, as in battery saver. Sharp costs nothing there.
          capped = slowest > 0 && average > slowest * 0.92;
          if (!capped && ratio <= 1) return;
          ratio = capped ? sharpest : Math.max(1, ratio - 0.25);
          slowest = average;
          fit();
        }
      };
      // Only the next look is made ready, and only once someone comes near. The rest never cost anything.
      let keen = false;
      const prepare = async (id: Look) => {
        await idle();
        if (!gone && scene.current) await lab.warm(nextLook(id), idle);
      };
      const play = () => {
        if (frame || !visible || document.hidden || !scene.current) return;
        last = 0;
        frame = requestAnimationFrame(tick);
      };
      const seen = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) play();
        else pause();
      });
      seen.observe(el);
      const tab = () => (document.hidden ? pause() : play());
      document.addEventListener("visibilitychange", tab);

      const locate = (event: PointerEvent) => {
        const box = el.getBoundingClientRect();
        return {
          x: ((event.clientX - box.left) / box.width) * 2 - 1,
          y: 1 - ((event.clientY - box.top) / box.height) * 2,
        };
      };
      let held: { x: number; y: number } | null = null;
      // A mouse can report many times a frame. Only the last place counts, read once in the frame itself.
      let moved: PointerEvent | null = null;
      const move = (event: PointerEvent) => {
        moved = event;
        touched = performance.now();
      };
      function aim() {
        if (!moved) return;
        const { clientX, clientY } = moved;
        const p = locate(moved);
        moved = null;
        const inside = Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1;
        lab.setPointer(p.x, p.y, inside);
        if (inside && !keen) {
          keen = true;
          void prepare(wanted.current);
        }
        if (held) {
          lab.drag(clientX - held.x, clientY - held.y);
          held = { x: clientX, y: clientY };
        } else {
          const cursor = !inside ? "" : lab.onSpring(p.x, p.y) ? "pointer" : lab.pointed ? "grab" : "";
          if (el!.style.cursor !== cursor) el!.style.cursor = cursor;
        }
      }
      const down = (event: PointerEvent) => {
        touched = performance.now();
        const p = locate(event);
        if (lab.onSpring(p.x, p.y)) {
          lab.pluck();
          tap("boing");
          return;
        }
        if (!lab.touches(p.x, p.y)) return;
        // A finger has no hover, so its press wakes the bars.
        lab.setPointer(p.x, p.y, true);
        held = { x: event.clientX, y: event.clientY };
        el.setPointerCapture(event.pointerId);
        el.style.cursor = "grabbing";
        lab.press();
        tap("stick", 1.25);
      };
      const up = (event: PointerEvent) => {
        touched = performance.now();
        if (event.pointerType === "touch") {
          moved = null;
          lab.leave();
        }
        if (!held) return;
        held = null;
        el.style.cursor = "";
        lab.release();
        tap("snap", 0.8);
      };
      window.addEventListener("pointermove", move, { passive: true });
      el.addEventListener("pointerdown", down);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
      undo.push(
        pause,
        () => seen.disconnect(),
        () => document.removeEventListener("visibilitychange", tab),
        () => window.removeEventListener("pointermove", move),
        () => el.removeEventListener("pointerdown", down),
        () => el.removeEventListener("pointerup", up),
        () => el.removeEventListener("pointercancel", up),
      );
      play();
    };

    // No WebGL, or only a software renderer: the poster is already in place.
    begin().catch(() => {
      scene.current = null;
      setLive(false);
    });
    return () => {
      gone = true;
      scene.current = null;
      morph.current = null;
      undo.reverse().forEach((stop) => stop());
    };
  }, []);

  useEffect(() => {
    if (wanted.current === style) return;
    wanted.current = style;
    const calm = reducedMotion();
    // The live scene announces the wave itself, once the new suit is ready.
    if (!morph.current) {
      void headingFont(style).then(() => {
        if (wanted.current === style) announce.current(style, calm || !host.current ? null : waveFrom(host.current, origin.current, style));
      });
    }
    if (morph.current) {
      morph.current(style);
    } else if (scene.current) {
      scene.current.setStyle(style);
      if (calm) scene.current.still();
    } else if (!calm && poster.current) {
      gsap.fromTo(
        poster.current,
        { scaleX: 1.07, scaleY: 0.86, transformOrigin: "50% 88%" },
        { scaleX: 1, scaleY: 1, duration: T.settle, ease: EASE.character },
      );
    }
  }, [style]);

  const next = (x?: number, y?: number) => {
    origin.current = x === undefined || y === undefined ? null : { x, y };
    onNext();
  };

  return (
    <div
      ref={host}
      role="button"
      tabIndex={0}
      aria-label={`The Chumps mascot, made of ${lookName(style)}. Change what it is made of`}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (!event.repeat) next();
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        const box = event.currentTarget.getBoundingClientRect();
        const x = event.clientX - box.left;
        const y = event.clientY - box.top;
        const lab = scene.current;
        if (lab && !lab.touches((x / box.width) * 2 - 1, 1 - (y / box.height) * 2)) return;
        const before = lastTap.current;
        const twice = event.timeStamp - before.at < DOUBLE.ms && Math.hypot(x - before.x, y - before.y) < DOUBLE.px;
        lastTap.current = { at: twice ? 0 : event.timeStamp, x, y };
        if (twice) next(x, y);
      }}
      className={`relative select-none ${className}`}
      style={{ touchAction: "pan-y" }}
    >
      <picture>
        <source media="(max-width: 1023px)" type="image/avif" srcSet={heroSmall(style)} />
        <img
          ref={poster}
          data-loads="poster"
          src={heroArt(style)}
          alt=""
          width={1188}
          height={936}
          fetchPriority="high"
          draggable={false}
          className={`absolute inset-0 size-full object-contain ${live ? "invisible" : ""}`}
        />
      </picture>
      <canvas ref={canvas} aria-hidden className={`mascot-canvas ${live ? "" : "invisible"}`} />
      <canvas ref={wave} width={0} height={0} aria-hidden className="mascot-canvas" />
    </div>
  );
}
