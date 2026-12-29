"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AiId } from "@/api/studioTypes";
import type { Format, StyleId } from "@/presets/styles";

interface Preferences {
  /** Film sound. Off until the visitor turns it on. */
  sound: boolean;
  /** Clicks and buzzes when something is tapped. */
  taps: boolean;
  style: StyleId;
  format: Format;
  /** Who plans films. Empty until chosen; then the first ready one is used. */
  ai: AiId | "";
  set: (next: Partial<Pick<Preferences, "sound" | "taps" | "style" | "format" | "ai">>) => void;
}

export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      sound: false,
      taps: true,
      style: "custom",
      format: "16:9",
      ai: "",
      set: (next) => set(next),
    }),
    {
      name: "chumps-preferences",
      skipHydration: true,
      partialize: ({ sound, taps, style, format, ai }) => ({ sound, taps, style, format, ai }),
    },
  ),
);

/** Read saved preferences after hydration, so server and client markup agree. */
export function useLoadPreferences() {
  useEffect(() => {
    // `persist` is missing when the browser blocks storage.
    void (usePreferences.persist as typeof usePreferences.persist | undefined)?.rehydrate();
  }, []);
}
