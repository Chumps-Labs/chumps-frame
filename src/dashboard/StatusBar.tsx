"use client";

import { about } from "@/api/progress";
import { Keycap } from "@/ui/Keycap";
import { DEMO_AI } from "./AiPicker";
import { chosenAi, useStudio } from "./store";

const FORMAT = { "16:9": "16:9", "9:16": "9:16", both: "16:9 and 9:16" };

/** One quiet line at the bottom: what is running, and the keys that work. */
export function StatusBar() {
  const studio = useStudio((s) => s.studio);
  const work = useStudio((s) => s.work);
  const format = useStudio((s) => s.draft.format);
  const picked = useStudio((s) => s.draft.ai);
  const unsaved = useStudio((s) => s.unsaved);
  const ai = chosenAi(picked, studio);
  const planner = ai === "demo" ? DEMO_AI : studio?.providers.find((p) => p.id === ai);

  return (
    <footer className="pixel flex h-7 flex-none items-center gap-5 overflow-hidden border-t border-line bg-ground px-4 text-[16px] leading-none whitespace-nowrap">
      <span className="flex-none">{!studio ? "Checking" : studio.engine ? "Engine on" : "Engine off"}</span>
      <span aria-live="polite" className="min-w-0 truncate">
        {work
          ? // The numbers come first, so a narrow window cuts the words, not them.
            [work.percent === null ? "" : `${work.percent}%`, work.left ? `${about(work.left)} left` : "", work.label].filter(Boolean).join(" · ")
          : unsaved
            ? "Not saved yet"
            : "Ready"}
      </span>
      <span className="hidden flex-none sm:inline">{FORMAT[format]}</span>
      <span className="hidden flex-none md:inline">{planner ? `${planner.name}${planner.ready ? "" : " not ready"}` : "No AI chosen"}</span>
      <span className="ml-auto hidden flex-none items-center gap-4 xl:flex">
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
