"use client";

import { useEffect, useRef, useState } from "react";
import { HOUSE_STYLES, STYLE_BY_ID, type HouseStyleId } from "@/presets/styles";
import { EASE, gsap, reducedMotion, T } from "@/ui/motion";
import type { MascotScene } from "./MascotScene";
import { tap } from "@/ui/sound";
import { heroArt } from "./posters";

const BEST_RATIO = 1.75;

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

/** The hero creature. A still render shows first; the live scene takes its place once it can run well. */
export function Mascot({ style, className = "" }: { style: HouseStyleId; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const poster = useRef<HTMLImageElement>(null);
  const scene = useRef<MascotScene | null>(null);
  const wanted = useRef(style);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = host.current;
    const view = canvas.current;
    if (!el || !view) return;
    const undo: (() => void)[] = [];
    let gone = false;

    const begin = async () => {
      await loaderGone();
      await idle();
      const { MascotScene } = await import("./MascotScene");
      if (gone) return;
      const lab = new MascotScene({ canvas: view, style: wanted.current });
      scene.current = lab;
      let ratio = Math.min(BEST_RATIO, Math.max(window.devicePixelRatio || 1, 1.5));
      const calm = reducedMotion();
      const fit = () => {
        lab.resize(el.clientWidth, el.clientHeight, ratio);
        if (calm) lab.still();
      };
      fit();
      const sizes = new ResizeObserver(fit);
      sizes.observe(el);
      const quit = () => {
        scene.current = null;
        setLive(false);
      };
      undo.push(() => sizes.disconnect(), () => lab.dispose());
      view.addEventListener("webglcontextlost", quit);
      undo.push(() => view.removeEventListener("webglcontextlost", quit));
      if (calm) {
        setLive(true);
        return;
      }

      let frame = 0;
      let last = 0;
      let drawn = 0;
      let slow = 0;
      let visible = true;
      const pause = () => {
        cancelAnimationFrame(frame);
        frame = 0;
      };
      const tick = (now: number) => {
        frame = requestAnimationFrame(tick);
        const ms = last ? now - last : 16;
        last = now;
        lab.frame(ms / 1000);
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
        if (drawn === 60) void prepare();
        const average = lab.measure(ms);
        if (average > 20 && ratio > 1) {
          ratio = Math.max(1, ratio - 0.25);
          fit();
        }
      };
      // The other suits are only made ready once the first one has proven smooth.
      const prepare = async () => {
        for (const { id } of HOUSE_STYLES) {
          await idle();
          if (gone || !scene.current) return;
          await lab.warm(id);
        }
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
      const move = (event: PointerEvent) => {
        const p = locate(event);
        const inside = Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1;
        lab.setPointer(p.x, p.y, inside);
        if (held) {
          lab.drag(event.clientX - held.x, event.clientY - held.y);
          held = { x: event.clientX, y: event.clientY };
        } else if (inside) {
          el.style.cursor = lab.onSpring(p.x, p.y) ? "pointer" : lab.touches(p.x, p.y) ? "grab" : "";
        }
      };
      const down = (event: PointerEvent) => {
        const p = locate(event);
        if (lab.onSpring(p.x, p.y)) {
          lab.pluck();
          tap("boing");
          return;
        }
        if (!lab.touches(p.x, p.y)) return;
        held = { x: event.clientX, y: event.clientY };
        el.setPointerCapture(event.pointerId);
        el.style.cursor = "grabbing";
        lab.press();
        tap("stick", 1.25);
      };
      const up = () => {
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
      undo.reverse().forEach((stop) => stop());
    };
  }, []);

  useEffect(() => {
    if (wanted.current === style) return;
    wanted.current = style;
    const calm = reducedMotion();
    if (scene.current) {
      scene.current.setStyle(style, calm);
      if (calm) scene.current.still();
    } else if (!calm && poster.current) {
      gsap.fromTo(
        poster.current,
        { scaleX: 1.07, scaleY: 0.86, transformOrigin: "50% 88%" },
        { scaleX: 1, scaleY: 1, duration: T.settle, ease: EASE.character },
      );
    }
  }, [style]);

  return (
    <div
      ref={host}
      role="img"
      aria-label={`The Chumps mascot, made in the ${STYLE_BY_ID[style].name} style`}
      className={`relative select-none ${className}`}
      style={{ touchAction: "pan-y" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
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
      <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full ${live ? "" : "invisible"}`} />
    </div>
  );
}
