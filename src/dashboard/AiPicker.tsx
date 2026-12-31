"use client";

import { useEffect, useRef, useState } from "react";
import { isKeyAi, type AiId, type AiProvider } from "@/api/studioTypes";
import { ChevronDown } from "@/ui/icons";
import { Popover } from "@/ui/Popover";
import { Segmented } from "@/ui/Segmented";
import { SquareFill } from "@/ui/SquareFill";
import { moveRadio } from "@/ui/StyleTile";
import { KeyAndModel, ModelAndEffort, settable, setTo } from "./AiOptions";
import { useStudio } from "./store";

export const DEMO_AI = {
  id: "demo" as const,
  name: "Demo, no AI",
  ready: true,
  note: "The built-in sample planner. It draws in your browser; no engine needed.",
};

/** The film an AI on this computer is making. */
export interface LocalFilm {
  film: string;
  name: string;
  percent: number;
}

type Row = Pick<AiProvider, "name" | "ready" | "note"> & { id: AiId; local?: boolean };

/** Where each AI works and who pays for it, which is what there is to choose between. */
export const AI_GROUPS: { id: "here" | "plans" | "keys"; title: string; has: (p: { id: AiId }) => boolean }[] = [
  { id: "here", title: "This computer", has: (p) => p.id === "qwen" || p.id === "demo" },
  { id: "plans", title: "Your plans", has: (p) => p.id !== "qwen" && p.id !== "demo" && !isKeyAi(p.id) },
  { id: "keys", title: "API keys", has: (p) => isKeyAi(p.id) },
];

export function Dot({ on }: { on: boolean }) {
  return <span aria-hidden className={`mt-1.5 size-2.5 flex-none ${on ? "bg-ok" : "border border-ink-2"}`} />;
}

/** Signing in or starting a model happens elsewhere, so the list is asked again each time it opens. */
function Recheck() {
  useEffect(() => useStudio.getState().refreshStudio(true), []);
  return null;
}

/** What the chosen AI can be set to, right under it and brought into view. */
function Options({ provider }: { provider: AiProvider }) {
  const box = useRef<HTMLElement>(null);
  // In braces: newer browsers return a promise from this, which React would take for a clean-up.
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <section ref={box} aria-label={`Settings for ${provider.name}`} className="grid gap-3 px-3 pt-2 pb-3 pl-9">
      {isKeyAi(provider.id) ? <KeyAndModel provider={provider} /> : <ModelAndEffort provider={provider} />}
    </section>
  );
}

/** The AIs, one group at a time, so that the keys are as easy to find as the plans. It opens at the one in use. */
function Menu({ value, all, providers, busy, onChange, close }: { value: AiId | ""; all: Row[]; providers: AiProvider[]; busy?: LocalFilm; onChange: (id: AiId) => void; close: () => void }) {
  const [group, setGroup] = useState(() => AI_GROUPS.find((g) => g.has({ id: value || "qwen" }))!.id);
  const list = all.filter(AI_GROUPS.find((g) => g.id === group)!.has);
  const provider = providers.find((p) => p.id === value);
  return (
    <div className="grid gap-2">
      <Recheck />
      <div className="scroll-thin overflow-x-auto px-1 pt-1">
        <Segmented label="Kind of AI" options={AI_GROUPS.map((g) => ({ value: g.id, label: g.title }))} value={group} onChange={setGroup} />
      </div>
      {/* Kept short enough to stay on screen above the composer on the start page. */}
      <div role="radiogroup" aria-label="Who plans the film" onKeyDown={moveRadio} className="scroll-thin grid max-h-[min(32vh,420px)] gap-1 overflow-y-auto">
        {!providers.length && <p className="px-3 py-2 text-[15px] text-ink-2">Looking for the AIs on this computer…</p>}
        {list.map((p, i) => (
          <div key={p.id} role="none">
            <button
              type="button"
              role="radio"
              aria-checked={p.id === value}
              tabIndex={p.id === value || (i === 0 && !list.some((x) => x.id === value)) ? 0 : -1}
              onClick={() => {
                onChange(p.id);
                // An AI with something to set stays open for it.
                if (p.id === "demo") close();
              }}
              className={`pixel-btn press flex w-full items-start gap-3 px-3 py-2 text-left ${p.id === value ? "[--rest:var(--ground)]" : ""}`}
            >
              <SquareFill />
              <Dot on={p.ready} />
              <span className="min-w-0">
                <span className="block font-medium">{p.name}</span>
                <span className="block text-[15px] text-ink-2">{busy && p.local ? `Making ${busy.name} now, ${busy.percent}% done. One film at a time.` : p.note}</span>
              </span>
            </button>
            {provider && p.id === value && settable(provider) && <Options provider={provider} />}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Who plans the film, beside the style and format in the composer. */
export function AiPicker({ value, providers, busy, onChange }: { value: AiId | ""; providers: AiProvider[]; busy?: LocalFilm; onChange: (id: AiId) => void }) {
  const all: Row[] = [...providers, DEMO_AI];
  const chosen = all.find((p) => p.id === value);
  const provider = providers.find((p) => p.id === value);
  const how = setTo(provider);
  return (
    <Popover
      label={chosen ? `Planned by ${chosen.name}` : "Choose who plans the film"}
      anchor="host"
      panelClassName="inset-x-0 bottom-[calc(100%+8px)] max-w-[520px] p-2"
      triggerClassName="inline-flex min-h-10 items-center gap-2 px-2 text-base font-medium"
      trigger={
        <>
          {chosen && (!chosen.ready || provider?.gone) && <span aria-hidden className="size-2.5 bg-warn" />}
          <span className="grid min-w-0 text-left leading-tight">
            <span>{chosen?.name ?? "Choose AI"}</span>
            {how && <span className="max-w-[24ch] truncate text-[13px] font-normal text-ink-2">{how}</span>}
          </span>
          <ChevronDown className="icon" aria-hidden />
        </>
      }
    >
      {(close) => <Menu value={value} all={all} providers={providers} busy={busy} onChange={onChange} close={close} />}
    </Popover>
  );
}
