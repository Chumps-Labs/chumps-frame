"use client";

import { Keycap } from "@/ui/Keycap";
import { useStudio } from "./store";

const FORMAT = { "16:9": "16:9", "9:16": "9:16", both: "16:9 and 9:16" };

/** One quiet line at the bottom: what is running, and the keys that work. */
export function StatusBar() {
  const engine = useStudio((s) => s.engine);
  const work = useStudio((s) => s.work);
  const format = useStudio((s) => s.draft.format);
  const unsaved = useStudio((s) => s.unsaved);

  return (
    <footer className="pixel flex h-7 flex-none items-center gap-5 overflow-hidden border-t border-line bg-ground px-4 text-[16px] leading-none whitespace-nowrap">
      <span>{engine?.mode === "live" ? "Live" : "Demo"}</span>
      <span aria-live="polite">
        {work ? `${work.label}${work.percent === null ? "" : ` ${work.percent}%`}` : unsaved ? "Not saved yet" : "Ready"}
      </span>
      <span className="hidden sm:inline">{FORMAT[format]}</span>
      <span className="hidden md:inline">{engine?.planner ? "Planning model on" : "Planning model off"}</span>
      <span className="ml-auto hidden items-center gap-4 lg:flex">
        <span className="inline-flex items-center gap-1.5">
          <Keycap label="Enter" match="Enter" /> Send
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Keycap label="Shift" match="Shift" />
          <Keycap label="Enter" match="Enter" /> New line
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Keycap label="/" match="/" /> Write
        </span>
      </span>
    </footer>
  );
}
