"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { create } from "zustand";
import type { HouseStyleId } from "@/presets/styles";
import { Button } from "@/ui/Button";

/** The style chosen in the hero. Every "Start a film" button carries it to the dashboard. */
export const useChoice = create<{ style: HouseStyleId; pick: (style: HouseStyleId) => void }>()((set) => ({
  style: "sew",
  pick: (style) => set({ style }),
}));

export function StartButton({
  variant = "primary",
  size,
  children = "Start a film",
}: {
  variant?: "primary" | "ink";
  size?: "m" | "l";
  children?: ReactNode;
}) {
  const style = useChoice((s) => s.style);
  const router = useRouter();
  const href = `/films?style=${style}`;
  // The dashboard's code is fetched when someone reaches for the button, not on every visit.
  const ready = () => router.prefetch(href);
  return (
    <Button href={href} prefetch={false} onPointerEnter={ready} onFocus={ready} variant={variant} size={size}>
      {children}
    </Button>
  );
}
