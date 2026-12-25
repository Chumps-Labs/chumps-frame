"use client";

import { PixelButton } from "./Button";
import { moveRadio } from "./StyleTile";

interface SegmentedProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}

/** A short row of choices where exactly one is on. */
export function Segmented<T extends string>({ options, value, onChange, label }: SegmentedProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={moveRadio} className="inline-flex w-fit pixel-frame p-1">
      {options.map((option) => (
        <PixelButton
          key={option.value}
          role="radio"
          aria-checked={option.value === value}
          tabIndex={option.value === value ? 0 : -1}
          onClick={() => onChange(option.value)}
          className={`min-h-8 px-2.5 text-[15px] font-medium whitespace-nowrap ${
            option.value === value ? "[--rest:var(--ink)] text-white" : "text-ink-2 hover:text-ink"
          }`}
        >
          {option.label}
        </PixelButton>
      ))}
    </div>
  );
}
