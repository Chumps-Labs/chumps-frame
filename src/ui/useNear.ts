"use client";

import { useEffect, useState, type RefObject } from "react";

/** True once the element has come close to the screen. Heavy parts wait for it. */
export function useNear(ref: RefObject<HTMLElement | null>, margin = "500px"): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNear(true);
      },
      { rootMargin: margin },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, [ref, near, margin]);
  return near;
}
