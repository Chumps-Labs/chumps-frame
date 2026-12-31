"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PixelButton } from "./Button";
import { Check, ChevronRight } from "./icons";

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect?: () => void;
  /** A second page of choices, in place of the first. */
  more?: MenuItem[];
  checked?: boolean;
  danger?: boolean;
}

/** Where a menu opens: at the pointer, or under a button. */
export interface MenuSpot {
  x: number;
  y: number;
}

/** A list of actions that floats over the page, so that no scrolling list cuts it off. Arrow keys move in it; Esc and a press elsewhere close it. */
export function Menu({ at, label, items, onClose }: { at: MenuSpot; label: string; items: MenuItem[]; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState<MenuItem | null>(null);
  const [spot, setSpot] = useState(at);
  const shown = page?.more ?? items;

  // It stays on the screen, wherever it was asked for.
  useLayoutEffect(() => {
    const box = panel.current!.getBoundingClientRect();
    setSpot({ x: Math.max(8, Math.min(at.x, window.innerWidth - box.width - 8)), y: Math.max(8, Math.min(at.y, window.innerHeight - box.height - 8)) });
    panel.current!.querySelector<HTMLElement>("[role^=menuitem]")?.focus();
  }, [at.x, at.y, page]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const outside = (event: Event) => {
      if (!panel.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", onClose);
      if (document.activeElement === document.body) opener?.focus();
    };
  }, [onClose]);

  const keys = (event: React.KeyboardEvent) => {
    const all = [...panel.current!.querySelectorAll<HTMLElement>("[role^=menuitem]")];
    const now = all.indexOf(document.activeElement as HTMLElement);
    const go = { ArrowDown: now + 1, ArrowUp: now - 1, Home: 0, End: all.length - 1 }[event.key];
    if (go !== undefined) {
      event.preventDefault();
      all[(go + all.length) % all.length]?.focus();
    } else if (event.key === "Escape" || event.key === "Tab" || (event.key === "ArrowLeft" && page)) {
      event.preventDefault();
      event.stopPropagation();
      if (page && event.key !== "Tab") setPage(null);
      else onClose();
    }
  };

  return createPortal(
    <div ref={panel} role="menu" aria-label={label} onKeyDown={keys} style={{ left: spot.x, top: spot.y }} className="card scroll-thin fixed z-[70] grid max-h-[min(420px,calc(100dvh-16px))] w-[232px] gap-0.5 overflow-y-auto p-2">
      {shown.map((item, i) => (
        <PixelButton
          key={`${i} ${item.label}`} // two projects may have one name
          role={item.checked === undefined ? "menuitem" : "menuitemradio"}
          aria-checked={item.checked}
          className={`flex min-h-10 w-full items-center gap-3 px-3 text-left text-[15px] font-medium ${item.danger ? "text-bad" : ""}`}
          onClick={() => {
            if (item.more) return setPage(item);
            onClose();
            item.onSelect?.();
          }}
        >
          {item.icon}
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {item.more && <ChevronRight className="icon" aria-hidden />}
          {item.checked && <Check className="icon" aria-hidden />}
        </PixelButton>
      ))}
    </div>,
    document.body,
  );
}
