"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { create } from "zustand";
import type { Look } from "@/mascot/looks";
import { Button } from "@/ui/Button";

/** What the hero mascot is made of. Blue fur is its own look, not a film style. Every "Start a film" button carries it to the dashboard. */
export const useChoice = create<{ style: Look; pick: (style: Look) => void }>()((set) => ({
  style: "fur",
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
  const href = style === "fur" ? "/films" : `/films?style=${style}`;
  // The dashboard's code is fetched when someone reaches for the button, not on every visit.
  const ready = () => router.prefetch(href);
  return (
    <Button href={href} prefetch={false} onPointerEnter={ready} onFocus={ready} variant={variant} size={size}>
      {children}
    </Button>
  );
}
