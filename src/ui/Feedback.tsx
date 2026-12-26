"use client";

import { useEffect } from "react";
import { useLoadPreferences } from "./preferences";
import { tap, type Tap } from "./sound";

const TARGETS = "[data-tap], button, a[href], [role='radio'], [role='tab'], select";
const NOTCHES = 48;

function kindOf(target: EventTarget | null): Tap | null {
  const el = target instanceof Element ? target.closest<HTMLElement>(TARGETS) : null;
  if (!el || el.matches(":disabled")) return null;
  // It makes its own sound.
  if (el.dataset.tap === "none") return null;
  if (el.dataset.tap) return el.dataset.tap as Tap;
  return el.matches("[role='radio'], [role='tab'], [aria-pressed]") ? "tick" : "press";
}

/** Tap feedback for the whole app. A control picks its own sound with data-tap. */
export function Feedback() {
  useLoadPreferences();

  useEffect(() => {
    let down: Tap | null = null;
    let heard = false;
    let notch = -1;

    // A mouse is answered on the way down. A finger may be starting a scroll, so it is answered on the click.
    const press = (event: PointerEvent) => {
      heard = false;
      if (event.pointerType === "touch" || event.button !== 0) return;
      down = kindOf(event.target);
      if (!down) return;
      heard = true;
      tap(down);
    };
    const release = () => {
      if (down === "press") tap("release");
      down = null;
    };
    const click = (event: MouseEvent) => {
      if (heard) {
        heard = false;
        return;
      }
      const kind = kindOf(event.target);
      if (kind) tap(kind);
    };
    const scrub = (event: Event) => {
      const slider = event.target;
      if (!(slider instanceof HTMLInputElement) || slider.type !== "range") return;
      const span = Number(slider.max) - Number(slider.min) || 1;
      const along = (Number(slider.value) - Number(slider.min)) / span;
      const next = Math.round(along * NOTCHES);
      if (next === notch) return;
      notch = next;
      tap("scrub", 0.9 + along * 0.35);
    };
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("pointerup", release, true);
    document.addEventListener("click", click, true);
    document.addEventListener("input", scrub, true);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("pointerup", release, true);
      document.removeEventListener("click", click, true);
      document.removeEventListener("input", scrub, true);
    };
  }, []);

  return null;
}
