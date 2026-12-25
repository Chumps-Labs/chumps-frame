"use client";

import { Close } from "./icons";
import type { ReactNode } from "react";
import { Brackets } from "./Brackets";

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
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          title={removeLabel}
          className="press grid size-8 flex-none place-items-center rounded-md text-ink-2 hover:bg-ground hover:text-ink"
        >
          <Close className="icon" aria-hidden />
        </button>
      )}
    </span>
  );
}
