"use client";

import { Close } from "./icons";
import type { ReactNode } from "react";
import { Brackets } from "./Brackets";
import { PixelButton } from "./Button";

interface ChipProps {
  /** An icon or a small 16:9 thumbnail. */
  lead?: ReactNode;
  children: ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
}

export function Chip({ lead, children, onRemove, removeLabel = "Remove" }: ChipProps) {
  return (
    <span className="brackets-host inline-flex min-h-10 max-w-full items-center gap-2 rounded-lg border border-line bg-surface py-1 pr-1 pl-2 text-base leading-snug">
      <Brackets />
      {lead}
      <span className="min-w-0 py-1 pr-1">{children}</span>
      {onRemove && (
        <PixelButton
          data-tap="cut"
          onClick={onRemove}
          aria-label={removeLabel}
          title={removeLabel}
          className="grid size-8 flex-none place-items-center text-ink-2 hover:text-ink"
        >
          <Close className="icon" aria-hidden />
        </PixelButton>
      )}
    </span>
  );
}
