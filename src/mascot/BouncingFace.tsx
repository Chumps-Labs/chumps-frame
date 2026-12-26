"use client";

import { useEffect, useRef, useState } from "react";
import { HOUSE_STYLES } from "@/presets/styles";
import { EASE, gsap, reducedMotion } from "@/ui/motion";
import { tap } from "@/ui/sound";
import { faceArt, FACE_EYES, pupilOf } from "./posters";

/** Seconds from the ground to the top of a bounce. */
const RISE = 0.44;

/**
 * The mascot as a sticker that never sits still. It changes style each time it lands. Its eyes follow the
 * pointer; close up it stops and leans in, and a tap sends it spinning.
 */
export function BouncingFace({ onLand, className = "" }: { onLand?: () => void; className?: string }) {
  const root = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLSpanElement>(null);
  /** Turns round its middle. The body squashes and leans from its feet. */
  const turn = useRef<HTMLSpanElement>(null);
  const shadow = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState(0);
  const [shut, setShut] = useState(false);
  const land = useRef(onLand);
  useEffect(() => {
    land.current = onLand;
  });

  useEffect(() => {
    const el = root.current;
    const face = body.current;
    const middle = turn.current;
    const ground = shadow.current;
    if (!el || !face || !middle || !ground) return;
    const calm = reducedMotion();
    const next = () => setAt((n) => (n + 1) % HOUSE_STYLES.length);

    const pupils = [...el.querySelectorAll<HTMLElement>("[data-pupil]")];
    const moves = pupils.map((pupil) => ({
      x: gsap.quickTo(pupil, "x", { duration: 0.24, ease: EASE.settle }),
      y: gsap.quickTo(pupil, "y", { duration: 0.24, ease: EASE.settle }),
    }));
    const follow = (event: PointerEvent) => {
      const box = face.getBoundingClientRect();
      moves.forEach((move, i) => {
        const eye = FACE_EYES.centres[i];
        const dx = event.clientX - (box.left + box.width * eye.x);
        const dy = event.clientY - (box.top + box.height * eye.y);
        const far = Math.hypot(dx, dy) || 1;
        const pull = Math.min(1, far / 120) * el.offsetWidth * FACE_EYES.radius * 0.32;
        move.x((dx / far) * pull);
        move.y((dy / far) * pull);
      });
    };
    window.addEventListener("pointermove", follow, { passive: true });

    if (calm) {
      // Nothing moves by itself. A tap still changes the style.
      el.addEventListener("click", next);
      return () => {
        window.removeEventListener("pointermove", follow);
        el.removeEventListener("click", next);
      };
    }

    let near = false;
    let flying = false;
    let blink = 0;
    let move: gsap.core.Timeline | null = null;

    const touchDown = () => {
      next();
      setShut(true);
      window.clearTimeout(blink);
      blink = window.setTimeout(() => setShut(false), 110);
      land.current?.();
    };
    /** One hop, from the ground back to the ground. */
    const hop = (height: number, spin = 0) => {
      const rise = RISE * Math.sqrt(height);
      const lean = spin ? 0 : gsap.utils.random(-7, 7);
      move?.kill();
      move = gsap
        .timeline({ onComplete: rest })
        .to(face, { scaleX: 1.12, scaleY: 0.84, duration: 0.09, ease: EASE.settle })
        .to(face, { yPercent: -62 * height, scaleX: 0.95, scaleY: 1.06, duration: rise, ease: "power2.out" })
        .to(face, { rotation: lean, duration: rise * 2, ease: "sine.inOut" }, "<")
        .fromTo(middle, { rotation: 0 }, { rotation: spin, duration: rise * 2, ease: "power1.inOut" }, "<")
        .to(ground, { scaleX: 1 - 0.42 * Math.min(1.3, height), opacity: 0.1, duration: rise, ease: "power2.out" }, "<")
        .to(face, { yPercent: 0, scaleX: 1, scaleY: 1, duration: rise, ease: "power2.in" }, `<${rise}`)
        .to(ground, { scaleX: 1, opacity: 0.2, duration: rise, ease: "power2.in" }, "<")
        .add(touchDown)
        .set(middle, { rotation: 0 })
        .to(face, { scaleX: 1.18, scaleY: 0.78, duration: 0.08, ease: EASE.settle })
        .to(ground, { scaleX: 1.12, duration: 0.08 }, "<")
        .to(face, { scaleX: 1, scaleY: 1, duration: 0.2, ease: EASE.character })
        .to(ground, { scaleX: 1, duration: 0.2 }, "<");
    };
    const rest = () => {
      flying = false;
      if (near) lookUp();
      else hop(1);
    };
    /** Someone is close: stop, lean in, and breathe. */
    const lookUp = () => {
      move?.kill();
      move = gsap
        .timeline()
        .to(face, { yPercent: 0, rotation: -5, scaleX: 1.1, scaleY: 1.1, duration: 0.3, ease: EASE.character })
        .to(ground, { scaleX: 1.08, opacity: 0.2, duration: 0.2 }, "<")
        .to(face, { rotation: 5, scaleY: 1.05, scaleX: 1.13, duration: 0.5, ease: "sine.inOut", repeat: -1, yoyo: true });
    };

    const enter = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      near = true;
      if (!flying) lookUp();
    };
    const leave = () => {
      if (!near) return;
      near = false;
      if (!flying) hop(1);
    };
    const click = () => {
      if (flying) return;
      flying = true;
      tap("boing");
      hop(1.5, 360);
    };
    const away = () => (document.hidden ? move?.pause() : move?.resume());

    hop(1);
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("click", click);
    document.addEventListener("visibilitychange", away);
    return () => {
      move?.kill();
      window.clearTimeout(blink);
      gsap.killTweensOf([face, middle, ground, ...pupils]);
      window.removeEventListener("pointermove", follow);
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("click", click);
      document.removeEventListener("visibilitychange", away);
    };
  }, []);

  const style = HOUSE_STYLES[at];
  const size = FACE_EYES.radius * 1.36 * 100;

  return (
    <button ref={root} type="button" data-tap="none" aria-label="Make the Chumps mascot jump" className={`relative block aspect-square touch-manipulation select-none ${className}`}>
      <span ref={shadow} aria-hidden className="absolute inset-x-[14%] bottom-[-3%] h-[7%] rounded-[50%] bg-ink opacity-20" />
      <span ref={body} aria-hidden className="absolute inset-0 block origin-[50%_92%]">
        <span ref={turn} className="absolute inset-0 block">
          {/* All of them stay in the page, so a change of style never flickers. */}
          {HOUSE_STYLES.map(({ id }) =>
            [false, true].map((closed) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={`${id}${closed}`}
                src={faceArt(id, closed)}
                alt=""
                width={520}
                height={520}
                draggable={false}
                className={`absolute inset-0 size-full ${id === style.id && closed === shut ? "" : "opacity-0"}`}
              />
            )),
          )}
          {FACE_EYES.centres.map((eye) => (
            <span
              key={eye.x}
              data-pupil
              className={`absolute rounded-full ${shut ? "opacity-0" : ""}`}
              style={{
                width: `${size}%`,
                height: `${size}%`,
                left: `${eye.x * 100 - size / 2}%`,
                top: `${eye.y * 100 - size / 2}%`,
                background: pupilOf(style.id),
              }}
            >
              <span className="absolute top-[16%] left-[18%] size-[30%] rounded-full bg-white" />
            </span>
          ))}
        </span>
      </span>
    </button>
  );
}
