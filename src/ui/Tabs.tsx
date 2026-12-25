"use client";

import type { KeyboardEvent } from "react";

interface TabsProps<T extends string> {
  tabs: readonly T[];
  value: T;
  onChange: (tab: T) => void;
  label: string;
  /** Prefix for tab and panel ids. */
  id: string;
}

export function Tabs<T extends string>({ tabs, value, onChange, label, id }: TabsProps<T>) {
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = tabs[(tabs.indexOf(value) + step + tabs.length) % tabs.length];
    onChange(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  };

  return (
    <div role="tablist" aria-label={label} onKeyDown={move} className="flex flex-wrap gap-1">
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          id={`${id}-tab-${tab}`}
          aria-selected={tab === value}
          aria-controls={`${id}-panel`}
          tabIndex={tab === value ? 0 : -1}
          onClick={() => onChange(tab)}
          className={`press relative min-h-10 rounded-lg px-3 text-base font-medium ${
            tab === value ? "text-ink" : "text-ink-2 hover:text-ink"
          }`}
        >
          {tab}
          <span aria-hidden className={`absolute inset-x-3 bottom-1 h-0.5 ${tab === value ? "bg-blue" : ""}`} />
        </button>
      ))}
    </div>
  );
}
