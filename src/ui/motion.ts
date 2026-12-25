import { gsap } from "gsap";
import { useSyncExternalStore } from "react";

/** Every animation on the site picks from these four durations and four eases. */
export const T = { tap: 0.08, quick: 0.16, move: 0.24, settle: 0.4 } as const;

export const EASE = {
  cut: "power3.out",
  settle: "power2.out",
  leave: "power2.in",
  character: "back.out(2.6)",
} as const;

const QUERY = "(prefers-reduced-motion: reduce)";

export function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia(QUERY).matches;
}

function subscribe(notify: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, reducedMotion, () => false);
}

export { gsap };
