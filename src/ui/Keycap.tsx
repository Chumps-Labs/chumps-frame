"use client";

import { useEffect, useState } from "react";

/** A pixel key that goes down when the real key goes down. */
export function Keycap({ label, match }: { label: string; match: string }) {
  const [down, setDown] = useState(false);

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key === match) setDown(true);
    };
    const lift = (event: KeyboardEvent) => {
      if (event.key === match) setDown(false);
    };
    const clear = () => setDown(false);
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", lift);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", lift);
      window.removeEventListener("blur", clear);
    };
  }, [match]);

  return (
    <kbd className="keycap" data-down={down}>
      {label}
    </kbd>
  );
}
