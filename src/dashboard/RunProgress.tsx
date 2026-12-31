"use client";

import { useEffect, useRef, useState } from "react";
import { about, clock } from "@/api/progress";
import type { RunStep } from "@/api/studioTypes";
import { Check, Close } from "@/ui/icons";
import type { LiveRun } from "./store";

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A bar of small blocks, like the rest of the pixel furniture. */
function Bar({ percent, label }: { percent: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-4 w-full border border-line bg-surface p-[3px]">
      <div
        className="h-full transition-[width] duration-1000 ease-linear"
        style={{ width: `${Math.max(2, percent)}%`, backgroundImage: "repeating-linear-gradient(90deg, var(--blue) 0 7px, transparent 7px 9px)" }}
      />
    </div>
  );
}

function StepRow({ step, seconds, detail }: { step: RunStep; seconds: number; detail: string }) {
  const working = step.state === "working";
  const time = working ? clock(seconds) : step.state === "done" ? (seconds >= 5 ? clock(seconds) : "") : step.estimate >= 20 ? about(step.estimate) : "";
  return (
    <li className={`grid grid-cols-[24px_minmax(0,1fr)_auto] items-start gap-x-2 ${step.state === "waiting" ? "text-ink-2" : ""}`}>
      <span className="grid size-6 place-items-center">
        {step.state === "done" ? (
          <Check className="icon text-ok" aria-label="Done" />
        ) : step.state === "failed" ? (
          <Close className="icon text-bad" aria-label="Did not work" />
        ) : working ? (
          <span className="pixel-step" aria-label="Working" />
        ) : (
          <span className="size-2.5 border border-ink-2" aria-hidden />
        )}
      </span>
      <span className="min-w-0">
        <span className={working ? "font-medium" : ""}>{step.label}</span>
        {working && detail && <span className="block text-base text-ink-2">{detail}</span>}
      </span>
      <span className="text-base text-ink-2 tabular-nums">{time}</span>
    </li>
  );
}

/** An engine run as it happens: a bar, the time left, and every step with what it is doing now. */
export function RunProgress({ live }: { live: LiveRun }) {
  const { view, at } = live;
  // The server is asked about once a second; the clock ticks in between.
  const [now, setNow] = useState(at);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    card.current?.scrollIntoView({ block: "nearest" });
  }, [view.steps.length]);

  const since = view.state === "running" ? Math.max(0, (now - at) / 1000) : 0;
  const title = view.kind === "render" ? "Rendering your film" : view.steps.some((s) => s.key === "setup") ? "Making your storyboard" : "Changing your storyboard";
  const left = view.left === null ? null : Math.max(0, view.left - since);
  const headline = view.slow ? "Taking longer than usual" : left === null ? "" : `${sentence(about(left))} left`;

  return (
    <div ref={card} className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="font-medium">{title}</p>
        <p className="text-base text-ink-2 tabular-nums" aria-live="polite">
          {headline}
        </p>
      </div>
      <Bar percent={view.percent} label={title} />
      <ul className="grid gap-1.5">
        {view.steps.map((step, i) => (
          <StepRow key={`${step.key}-${i}`} step={step} seconds={(step.seconds ?? 0) + (step.state === "working" ? since : 0)} detail={view.detail} />
        ))}
      </ul>
      <p className="text-[15px] text-ink-2 tabular-nums">{clock(view.elapsed + since)} so far. It goes on being made if you open another film.</p>
    </div>
  );
}
