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
  /** Falling snow behind the dashboard. */
  snow: boolean;
  style: StyleId;
  format: Format;
  /** Who plans films. Empty until chosen; then the first ready one is used. */
  ai: AiId | "";
  /** Widths of the dashboard columns in px. 0 is the default. */
  sidebarWidth: number;
  filmWidth: number;
  set: (next: Partial<Omit<Preferences, "set">>) => void;
}

export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      sound: false,
      taps: true,
      snow: true,
      style: "custom",
      format: "16:9",
      ai: "",
      sidebarWidth: 0,
      filmWidth: 0,
      set: (next) => set(next),
    }),
    {
      name: "chumps-preferences",
      skipHydration: true,
      partialize: ({ sound, taps, snow, style, format, ai, sidebarWidth, filmWidth }) => ({ sound, taps, snow, style, format, ai, sidebarWidth, filmWidth }),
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
