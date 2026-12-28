"use client";

import { useEffect, useRef, useState } from "react";
import { EASE, gsap, reducedMotion, T } from "@/ui/motion";
import { Sticker } from "@/ui/Sticker";
import type { Look } from "./looks";
import { faceArt, FACE_EYES } from "./posters";

interface WatchingStickerProps {
  /** What it is made of. */
  look?: Look;
  width: number;
  tilt?: number;
  peel?: boolean;
  keep?: string;
  /** Eyes shut until someone comes near. */
  sleeps?: boolean;
  className?: string;
}

/** The mascot as a sticker, made of anything. Its pupils follow the pointer. */
export function WatchingSticker({ look = "fur", width, tilt = 0, peel = false, keep, sleeps = false, className = "" }: WatchingStickerProps) {
  const root = useRef<HTMLDivElement>(null);
  const eyes = FACE_EYES[look];
  const [awake, setAwake] = useState(!sleeps);

  useEffect(() => {
    const el = root.current;
    if (!el || !awake || reducedMotion()) return;
    const pupils = [...el.querySelectorAll<HTMLElement>("[data-pupil]")];
    const reach = width * eyes.reach;
    const moves = pupils.map((pupil) => ({
      x: gsap.quickTo(pupil, "x", { duration: T.move, ease: EASE.settle }),
      y: gsap.quickTo(pupil, "y", { duration: T.move, ease: EASE.settle }),
    }));
    const follow = (event: PointerEvent) => {
      const box = (el.querySelector(".sticker-body") ?? el).getBoundingClientRect();
      moves.forEach((move, i) => {
        const eye = eyes.centres[i];
        const dx = event.clientX - (box.left + box.width * eye.x);
        const dy = event.clientY - (box.top + box.height * eye.y);
        const far = Math.hypot(dx, dy) || 1;
        const pull = Math.min(1, far / 120) * reach;
        move.x((dx / far) * pull);
        move.y((dy / far) * pull);
      });
    };
    window.addEventListener("pointermove", follow, { passive: true });
    return () => {
      window.removeEventListener("pointermove", follow);
      gsap.killTweensOf(pupils);
    };
  }, [awake, eyes, width]);

  const pupil = width * eyes.pupil;

  return (
    <div
      ref={root}
      className={className}
      style={{ width, height: width, pointerEvents: peel ? "none" : undefined }}
      onPointerEnter={() => setAwake(true)}
      onPointerLeave={() => sleeps && setAwake(false)}
    >
      <Sticker src={faceArt(look, !awake)} width={width} tilt={tilt} peel={peel} keep={keep}>
        {awake &&
          eyes.centres.map((eye) => (
            <span
              key={eye.x}
              data-pupil
              className="absolute rounded-full"
              style={{
                background: eyes.fill,
                width: pupil,
                height: pupil,
                left: width * eye.x - pupil / 2,
                top: width * eye.y - pupil / 2,
              }}
            />
          ))}
      </Sticker>
    </div>
  );
}
