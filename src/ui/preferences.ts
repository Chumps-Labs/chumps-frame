"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Format, StyleId } from "@/presets/styles";

interface Preferences {
  /** Off until the visitor turns it on. */
  sound: boolean;
  style: StyleId;
  format: Format;
  set: (next: Partial<Pick<Preferences, "sound" | "style" | "format">>) => void;
}

export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      sound: false,
      style: "custom",
      format: "16:9",
      set: (next) => set(next),
    }),
    {
      name: "chumps-preferences",
      skipHydration: true,
      partialize: ({ sound, style, format }) => ({ sound, style, format }),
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
