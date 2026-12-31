"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { SquareFill } from "./SquareFill";

interface PopoverProps {
  /** Contents of the trigger button. */
  trigger: ReactNode;
  triggerClassName: string;
  label: string;
  panelClassName?: string;
  /** "own" hangs from the button, "host" spans the nearest positioned parent. */
  anchor?: "own" | "host";
  disabled?: boolean;
  children: (close: () => void) => ReactNode;
}

/** Space between a card and the edge of the window. */
const EDGE = 8;

/** A button with a card attached. Closes on Esc, on an outside press and after a choice. */
export function Popover({
  trigger,
  triggerClassName,
  label,
  panelClassName = "",
  anchor = "own",
  disabled,
  children,
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  // Before paint: slide the card back inside the window, and inside whatever would cut it off.
  useLayoutEffect(() => {
    const card = panel.current;
    if (!open || !card) return;
    const fit = () => {
      card.style.translate = card.style.maxHeight = "";
      let { left, right, top, bottom } = { left: 0, right: document.documentElement.clientWidth, top: 0, bottom: window.innerHeight };
      for (let el = card.parentElement; el; el = el.parentElement) {
        if (getComputedStyle(el).overflowX === "visible") continue;
        const edge = el.getBoundingClientRect();
        left = Math.max(left, edge.left);
        right = Math.min(right, edge.right);
      }
      card.style.maxWidth = `${right - left - EDGE * 2}px`;
      const box = card.getBoundingClientRect();
      const x = Math.max(left + EDGE - box.left, Math.min(0, right - EDGE - box.right));
      if (x) card.style.translate = `${Math.round(x)}px 0`;
      const spill = box.bottom + EDGE - bottom;
      if (spill > 0 && box.top > top) {
        card.style.maxHeight = `${Math.max(120, box.height - spill)}px`;
        card.style.overflowY = "auto";
      }
    };
    fit();
    // In a scrolling list there may be no room below. Bring it into view.
    card.scrollIntoView({ block: "nearest", behavior: "instant" });
    const sizes = new ResizeObserver(fit);
    sizes.observe(document.documentElement);
    if (root.current) sizes.observe(root.current);
    return () => sizes.disconnect();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const opener = button.current;
    const first = panel.current?.querySelector<HTMLElement>('[aria-checked="true"], button, a, input, textarea');
    first?.focus();
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape, true);
      // The panel is gone by now. If focus went with it, hand it back to the button.
      if (document.activeElement === document.body) opener?.focus();
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div ref={root} className={anchor === "own" ? "relative" : ""}>
      <button
        ref={button}
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((value) => !value)}
        className={`pixel-btn press ${triggerClassName}`}
      >
        <SquareFill />
        {trigger}
      </button>
      {open && (
        <div ref={panel} id={id} className={`card absolute z-30 ${panelClassName}`}>
          {children(close)}
        </div>
      )}
    </div>
  );
}
