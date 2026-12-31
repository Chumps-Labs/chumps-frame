"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { EASE, gsap, reducedMotion, T } from "./motion";
import { tap } from "./sound";
import { useNear } from "./useNear";
import { findSpot, keepSpot, placeOf, spotAt, type Spot } from "./stickerSpots";

interface StickerProps {
  src: string;
  width: number;
  tilt?: number;
  /** Let it be peeled off, carried and pasted somewhere else. Landing page only. */
  peel?: boolean;
  /** A name to remember its pasted place by, across visits. */
  keep?: string;
  className?: string;
  /** On the first screen: load it with the page. Others wait until they are near. */
  first?: boolean;
  children?: ReactNode;
}

/** A press that travels less than this is a tap. */
const SLOP = 6;
/** Let go this close to where it came from and it goes back exactly there. */
const HOME = 44;
const CORNER = 0.57;

/**
 * Die-cut art. A corner lifts on hover. A tap peels the whole sticker off and it follows the
 * pointer until the next tap pastes it. Dragging does the same in one movement. Esc puts it back.
 */
export function Sticker({ src, width, tilt = 0, peel = false, keep, className = "", first = false, children }: StickerProps) {
  const place = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const flap = useRef<HTMLDivElement>(null);

  // Before paint, so a pasted sticker is never seen at its old place first.
  useLayoutEffect(() => {
    const home = place.current;
    const el = body.current;
    const face = front.current;
    const back = flap.current;
    const under = shadow.current;
    if (!home || !el || !face || !back || !under || !peel) return;

    const state = { fold: 0 };
    let held = false;
    let spot: Spot | null = keep ? findSpot(keep) : null;
    let press: { x: number; y: number; dx: number; dy: number; moved: boolean } | null = null;
    let dragged = false;
    /** The last pointer place while carrying, and how far it is from the sticker's middle. */
    let hand = { x: 0, y: 0, dx: 0, dy: 0 };

    /** 0 is flat, 1 has the diagonal folded, 2 is turned right over. */
    const paint = () => {
      const size = el.offsetWidth;
      const f = Math.min(state.fold, 1.98) * size;
      if (f < 1) {
        face.style.clipPath = under.style.clipPath = "none";
        back.style.visibility = "hidden";
        return;
      }
      // Everything past the line x + y = c is folded back over it.
      const c = size * 2 - f;
      const [kept, turned] =
        f <= size
          ? [
              `polygon(0 0, ${size}px 0, ${size}px ${size - f}px, ${size - f}px ${size}px, 0 ${size}px)`,
              `polygon(${size}px ${size - f}px, ${size}px ${size}px, ${size - f}px ${size}px)`,
            ]
          : [
              `polygon(0 0, ${c}px 0, 0 ${c}px)`,
              `polygon(${c}px 0, ${size}px 0, ${size}px ${size}px, 0 ${size}px, 0 ${c}px)`,
            ];
      face.style.clipPath = under.style.clipPath = kept;
      back.style.visibility = "visible";
      back.style.clipPath = turned;
      back.style.transform = `matrix(0, -1, -1, 0, ${c}, ${c})`;
    };
    paint();

    const fold = (to: number, duration: number = T.move) => {
      gsap.killTweensOf(state);
      if (reducedMotion()) return;
      gsap.to(state, { fold: to, duration, ease: EASE.settle, onUpdate: paint });
    };

    /** Offsets from home that put the sticker's middle under a point, kept inside the page. */
    const offsetsFor = (x: number, y: number) => {
      const box = home.getBoundingClientRect();
      const half = el.offsetWidth / 2;
      const page = document.documentElement;
      const top = half - window.scrollY;
      return {
        x: gsap.utils.clamp(half, page.clientWidth - half, x) - (box.left + half),
        y: gsap.utils.clamp(top, page.scrollHeight - half - window.scrollY, y) - (box.top + half),
      };
    };

    const follow = (x: number, y: number) => {
      const lean = gsap.utils.clamp(-16, 16, (x - hand.x) * 0.9);
      hand = { ...hand, x, y };
      gsap.to(el, {
        ...offsetsFor(x - hand.dx, y - hand.dy),
        rotation: tilt + lean,
        duration: reducedMotion() ? 0 : 0.14,
        ease: EASE.settle,
        overwrite: "auto",
      });
    };

    const lift = () => {
      held = true;
      home.dataset.off = "true";
      home.dataset.held = "true";
      home.dataset.peeled = "true";
      tap("peel");
      if (reducedMotion()) return;
      gsap.killTweensOf(state);
      gsap
        .timeline()
        .to(state, { fold: 1.5, duration: 0.26, ease: "power2.in", onUpdate: paint })
        .to(state, { fold: 0.6, duration: 0.34, ease: "back.out(1.5)", onUpdate: paint });
      gsap.to(el, { scale: 1.1, duration: 0.5, ease: EASE.character, overwrite: "auto" });
    };

    const paste = (goHome = false) => {
      held = false;
      stopCarrying();
      const to = offsetsFor(hand.x - hand.dx, hand.y - hand.dy);
      const back_ = goHome || Math.hypot(to.x, to.y) < HOME;
      delete home.dataset.held;
      const box = home.getBoundingClientRect();
      const half = el.offsetWidth / 2;
      spot = back_ ? null : spotAt(box.left + half + to.x, box.top + half + to.y);
      if (keep) keepSpot(keep, spot);
      const calm = reducedMotion();
      fold(0, 0.2);
      gsap.killTweensOf(el);
      gsap
        .timeline({
          onComplete: () => {
            if (!back_) return;
            delete home.dataset.off;
            delete home.dataset.peeled;
          },
        })
        .to(el, { x: back_ ? 0 : to.x, y: back_ ? 0 : to.y, rotation: tilt, duration: calm ? 0 : goHome ? T.settle : 0.14, ease: EASE.settle })
        .to(el, { scale: 0.94, duration: calm ? 0 : T.tap, ease: EASE.leave, onComplete: () => tap("stick") })
        .to(el, { scale: 1, duration: calm ? 0 : T.settle, ease: EASE.character });
    };

    /* Carrying: between the tap that peels and the tap that pastes. */
    const carryMove = (event: PointerEvent) => {
      if (event.pointerType !== "touch" && !press) follow(event.clientX, event.clientY);
    };
    const carryTap = (event: MouseEvent) => {
      // This tap is for the sticker. Whatever is underneath must not get it.
      event.preventDefault();
      event.stopPropagation();
      hand = { x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
      paste();
    };
    const carryScroll = () => follow(hand.x, hand.y);
    const carryKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") paste(true);
    };
    const carry = () => {
      window.addEventListener("pointermove", carryMove, { passive: true });
      window.addEventListener("click", carryTap, true);
      window.addEventListener("scroll", carryScroll, { passive: true });
      window.addEventListener("keydown", carryKey);
    };
    const stopCarrying = () => {
      window.removeEventListener("pointermove", carryMove);
      window.removeEventListener("click", carryTap, true);
      window.removeEventListener("scroll", carryScroll);
      window.removeEventListener("keydown", carryKey);
    };

    // The art stops short of its box, so the fold starts well inside it.
    const enter = () => {
      if (!held) fold(CORNER);
    };
    const leave = () => {
      if (!held) fold(0);
    };
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const box = home.getBoundingClientRect();
      const half = el.offsetWidth / 2;
      const middle = {
        x: box.left + half + Number(gsap.getProperty(el, "x")),
        y: box.top + half + Number(gsap.getProperty(el, "y")),
      };
      dragged = false;
      press = { x: event.clientX, y: event.clientY, dx: event.clientX - middle.x, dy: event.clientY - middle.y, moved: false };
      el.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (!press) return;
      if (!press.moved) {
        if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < SLOP) return;
        press.moved = true;
        hand = { x: event.clientX, y: event.clientY, dx: press.dx, dy: press.dy };
        if (!held) lift();
      }
      follow(event.clientX, event.clientY);
    };
    const up = () => {
      if (!press) return;
      dragged = press.moved;
      press = null;
      if (dragged) paste();
    };
    const click = (event: MouseEvent) => {
      if (dragged || held) return;
      hand = { x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
      lift();
      // A mouse takes the sticker along. After a finger's tap it waits, loose, for the next one.
      follow(event.clientX, event.clientY);
      carry();
    };
    /** Back to its spot after the page around it changed size. */
    const settle = () => {
      if (!spot || held || press || !home.offsetWidth || gsap.isTweening(el)) return;
      const at = placeOf(spot);
      gsap.set(el, { ...offsetsFor(at.x, at.y), rotation: tilt });
      home.dataset.off = "true";
    };
    settle();
    const sizes = new ResizeObserver(settle);
    sizes.observe(document.body);
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("click", click);
    return () => {
      stopCarrying();
      gsap.killTweensOf([state, el]);
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("click", click);
      sizes.disconnect();
    };
  }, [peel, tilt, keep]);

  // Hidden and far away stickers are never downloaded.
  const near = useNear(body, "400px") || first;
  const mask = near ? { maskImage: `url(${src})`, WebkitMaskImage: `url(${src})` } : { visibility: "hidden" as const };
  const turn = { transform: `rotate(${tilt}deg)` };

  return (
    <div ref={place} aria-hidden className={`${peel ? "sticker" : "relative"} ${className}`} style={{ width, height: width }}>
      {peel && <div className="sticker-mark" style={{ ...mask, ...turn }} />}
      <div ref={body} className="sticker-body" style={turn}>
        <div ref={shadow} className="sticker-shadow" style={mask} />
        <div ref={front} className="relative size-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {near && <img src={src} alt="" width={360} height={360} fetchPriority={first ? "high" : undefined} draggable={false} className="block size-full" />}
          {near && children}
        </div>
        {peel && (
          <div className="sticker-lift">
            <div ref={flap} className="sticker-flap" style={{ ...mask, visibility: "hidden" }} />
          </div>
        )}
      </div>
    </div>
  );
}
