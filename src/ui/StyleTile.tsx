"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Brackets } from "./Brackets";
import { EASE, gsap, reducedMotion, T } from "./motion";
import { tap } from "./sound";
import { SquareFill } from "./SquareFill";

interface StyleTileProps {
  name: string;
  /** Image path for a house style, or a node for "My own style". */
  art: string | ReactNode;
  selected: boolean;
  onSelect: () => void;
  size?: "l" | "m";
  /** The blue bar over the chosen tile on the landing page. */
  bar?: boolean;
}

/** A style choice. Picking one makes it hop; the old choice sits back down. */
export function StyleTile({ name, art, selected, onSelect, size = "l", bar = false }: StyleTileProps) {
  const figure = useRef<HTMLSpanElement>(null);
  const shadow = useRef<HTMLSpanElement>(null);
  const was = useRef(selected);

  useEffect(() => {
    const body = figure.current;
    const ground = shadow.current;
    if (!body || !ground || was.current === selected) return;
    was.current = selected;
    if (reducedMotion()) return;
    gsap.killTweensOf([body, ground]);
    const move = gsap.timeline();
    if (selected) {
      move
        .to(body, { scaleX: 1.12, scaleY: 0.82, duration: T.tap, ease: EASE.settle })
        .to(body, { y: -14, scaleX: 0.95, scaleY: 1.08, duration: T.quick, ease: EASE.settle })
        .to(ground, { scaleX: 0.55, duration: T.quick, ease: EASE.settle }, "<")
        .to(body, { y: 0, duration: T.quick, ease: EASE.leave })
        .to(ground, { scaleX: 1.12, duration: T.quick, ease: EASE.leave }, "<")
        .to(body, { scaleX: 1.1, scaleY: 0.86, duration: T.tap, ease: EASE.settle, onStart: () => tap("snap") })
        .to(body, { scaleX: 1, scaleY: 1, duration: T.move, ease: EASE.character })
        .to(ground, { scaleX: 1, duration: T.move, ease: EASE.settle }, "<");
    } else {
      move
        .to(body, { scaleX: 1.05, scaleY: 0.92, y: 0, duration: T.tap, ease: EASE.settle })
        .to(body, { scaleX: 1, scaleY: 1, duration: T.move, ease: EASE.character })
        .to(ground, { scaleX: 1, duration: T.move }, "<");
    }
    return () => {
      move.progress(1);
    };
  }, [selected]);

  const art_ =
    typeof art === "string" ? (
      // The renders are already sized for this slot.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={art} alt="" width={232} height={232} draggable={false} className="block size-full" />
    ) : (
      art
    );

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      className={`pixel-btn press flex min-w-0 flex-col items-center gap-2 text-center ${
        size === "l" ? "px-2 pt-5 pb-3" : "px-1 py-2"
      }`}
    >
      <SquareFill />
      {bar && (
        <span
          aria-hidden
          className="absolute inset-x-0 -top-px h-[3px] bg-blue transition-transform duration-[160ms]"
          style={{ transform: `scaleX(${selected ? 1 : 0})` }}
        />
      )}
      <span className="brackets-host block px-1">
        <Brackets on={selected} />
        <span ref={shadow} aria-hidden className="absolute inset-x-[22%] bottom-[7%] h-1.5 rounded-[50%] bg-ink/15" />
        <span ref={figure} className={`relative block origin-bottom ${size === "l" ? "size-14 sm:size-16" : "size-14"}`}>
          {art_}
        </span>
      </span>
      <span className={`max-w-full leading-tight font-medium wrap-normal hyphens-auto ${size === "l" ? "text-base sm:text-[17px]" : "text-base"}`}>{name}</span>
    </button>
  );
}

/** Arrow keys for any group of role="radio" buttons. */
export function moveRadio(event: KeyboardEvent<HTMLElement>) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (!step) return;
  const radios = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const at = radios.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  event.preventDefault();
  const next = radios[(at + step + radios.length) % radios.length];
  next.focus();
  next.click();
}
