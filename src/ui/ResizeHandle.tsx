"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

const STEP = 24;

interface ResizeHandleProps {
  label: string;
  /** Id of the panel it sizes. */
  controls: string;
  /** Where that panel lies, seen from the handle. */
  side: "left" | "right";
  /** CSS variable on the page root that holds the width while dragging and after. */
  variable: string;
  /** Saved width in px, or 0 for the default. */
  width: number;
  min: number;
  max: number;
  /** Room in px that the column on the other side always keeps. */
  keep: number;
  /** A third column that may shrink as well, down to `min`. */
  yields?: { id: string; min: number };
  onWidth: (width: number) => void;
  /** Dragged far below its smallest width. */
  onCollapse: () => void;
}

/**
 * The edge between two columns. Drag it, use the arrow keys, or double-click for the default width.
 * A drag only writes a CSS variable once a frame, so nothing is rendered again until it ends.
 */
export function ResizeHandle({ label, controls, side, variable, width, min, max, keep, yields, onWidth, onCollapse }: ResizeHandleProps) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; from: number; to: number; frame: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (width) root.style.setProperty(variable, `${width}px`);
    else root.style.removeProperty(variable);
  }, [variable, width]);

  useEffect(
    () => () => {
      if (drag.current) cancelAnimationFrame(drag.current.frame);
      delete document.documentElement.dataset.resizing;
    },
    [],
  );

  const panel = () => document.getElementById(controls);
  const measure = () => panel()?.getBoundingClientRect().width ?? min;
  /** The other column must keep its room, whatever the window size. */
  const fit = (wanted: number) => {
    const other = side === "left" ? ref.current?.nextElementSibling : ref.current?.previousElementSibling;
    const third = yields && document.getElementById(yields.id);
    const spare = Math.max(0, (other?.getBoundingClientRect().width ?? 0) - keep) + (third ? Math.max(0, third.getBoundingClientRect().width - yields.min) : 0);
    return Math.round(Math.max(min, Math.min(max, measure() + spare, wanted)));
  };

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const from = measure();
    drag.current = { x: event.clientX, from, to: from, frame: 0 };
    document.documentElement.dataset.resizing = "";
    setBusy(true);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const now = drag.current;
    if (!now) return;
    now.to = now.from + (event.clientX - now.x) * (side === "left" ? 1 : -1);
    now.frame ||= requestAnimationFrame(() => {
      now.frame = 0;
      document.documentElement.style.setProperty(variable, `${fit(now.to)}px`);
    });
  };
  const up = () => {
    const now = drag.current;
    if (!now) return;
    drag.current = null;
    cancelAnimationFrame(now.frame);
    delete document.documentElement.dataset.resizing;
    setBusy(false);
    if (now.to === now.from) return;
    if (now.to < min * 0.6) {
      // It comes back at the width it had.
      document.documentElement.style.setProperty(variable, `${now.from}px`);
      onCollapse();
      return;
    }
    const next = fit(now.to);
    document.documentElement.style.setProperty(variable, `${next}px`);
    onWidth(next);
  };
  const keys = (event: KeyboardEvent) => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (way) {
      event.preventDefault();
      onWidth(fit(measure() + way * (side === "left" ? 1 : -1) * STEP * (event.shiftKey ? 4 : 1)));
    } else if (event.key === "Home" || event.key === "Enter") {
      event.preventDefault();
      onWidth(0);
    }
  };

  return (
    <div
      ref={ref}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-controls={controls}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width || undefined}
      aria-valuetext={width ? `${width} pixels` : "Default width"}
      tabIndex={0}
      title="Drag to resize. Double-click to reset."
      data-busy={busy || undefined}
      className="resize-handle"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={() => onWidth(0)}
      onKeyDown={keys}
    />
  );
}
