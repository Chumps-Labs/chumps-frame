"use client";

import { useEffect } from "react";
import type { AiId, AiProvider } from "@/api/studioTypes";
import { ChevronDown } from "@/ui/icons";
import { Popover } from "@/ui/Popover";
import { SquareFill } from "@/ui/SquareFill";
import { moveRadio } from "@/ui/StyleTile";
import { useStudio } from "./store";

export const DEMO_AI = {
  id: "demo" as const,
  name: "Demo, no AI",
  ready: true,
  note: "The built-in sample planner. It draws in your browser; no engine needed.",
};

export function Dot({ on }: { on: boolean }) {
  return <span aria-hidden className={`mt-1.5 size-2.5 flex-none ${on ? "bg-ok" : "border border-ink-2"}`} />;
}

/** Signing in or starting a model happens elsewhere, so the list is asked again each time it opens. */
function Recheck() {
  useEffect(() => useStudio.getState().refreshStudio(true), []);
  return null;
}

/** Who plans the film, beside the style and format in the composer. */
export function AiPicker({ value, providers, onChange }: { value: AiId | ""; providers: AiProvider[]; onChange: (id: AiId) => void }) {
  const all = [...providers, DEMO_AI];
  const chosen = all.find((p) => p.id === value);
  return (
    <Popover
      label={chosen ? `Planned by ${chosen.name}` : "Choose who plans the film"}
      anchor="host"
      panelClassName="inset-x-0 bottom-[calc(100%+8px)] max-w-[460px] p-2"
      triggerClassName="inline-flex min-h-10 items-center gap-2 px-2 text-base font-medium"
      trigger={
        <>
          {chosen && !chosen.ready && <span aria-hidden className="size-2.5 bg-warn" />}
          {chosen?.name ?? "Choose AI"}
          <ChevronDown className="icon" aria-hidden />
        </>
      }
    >
      {(close) => (
        <>
          <Recheck />
          {/* Kept short enough to stay on screen above the composer on the start page. */}
          <div role="radiogroup" aria-label="Who plans the film" onKeyDown={moveRadio} className="scroll-thin grid max-h-[40vh] gap-1 overflow-y-auto">
            {all.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={p.id === value}
                tabIndex={p.id === value || (!value && p === all[0]) ? 0 : -1}
                onClick={() => {
                  onChange(p.id);
                  close();
                }}
                className={`pixel-btn press flex w-full items-start gap-3 px-3 py-2 text-left ${p.id === value ? "[--rest:var(--ground)]" : ""}`}
              >
                <SquareFill />
                <Dot on={p.ready} />
                <span className="min-w-0">
                  <span className="block font-medium">{p.name}</span>
                  <span className="block text-[15px] text-ink-2">{p.note}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </Popover>
  );
}
