"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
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
