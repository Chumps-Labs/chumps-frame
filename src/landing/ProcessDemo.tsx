"use client";

import { useEffect, useRef, useState } from "react";
import type { Step } from "@/api/types";
import { Composer } from "@/dashboard/Composer";
import { LabMessage, ProgressLines, YourMessage } from "@/dashboard/messages";
import type { DraftAttachment } from "@/dashboard/store";
import { WatchingSticker } from "@/mascot/WatchingSticker";
import { Button } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { useReducedMotion } from "@/ui/motion";
import { Tabs } from "@/ui/Tabs";
import { VideoPlayer, type VideoHandle } from "@/ui/VideoPlayer";
import { CHARACTER, SHOTS, shotSeconds, shotStill } from "./clips";
import { ExampleBrand } from "./ExampleBrand";
import { useNear } from "@/ui/useNear";

/** One example, told with the real dashboard parts. Each entry is a moment and how long it stays. It waits at "words" until someone presses Send. */
const SCRIPT = [
  { name: "empty", stay: 700 },
  { name: "pictures", stay: 1000 },
  { name: "words", stay: 0 },
  { name: "sent", stay: 500 },
  { name: "looking", stay: 1100 },
  { name: "planning", stay: 500 },
  { name: "shots", stay: SHOTS.length * 190 + 500 },
  { name: "checking", stay: 900 },
  { name: "playing", stay: 0 },
] as const;

const at = (name: (typeof SCRIPT)[number]["name"]) => SCRIPT.findIndex((moment) => moment.name === name);
const LAST = SCRIPT.length - 1;
const TABS = ["Preview", "Storyboard", "Brand"] as const;
/** How many shots fit beside the conversation. */
const SHORT = 4;
const WORDS =
  "Make a launch film for my productivity app. A custom character lives on your computer. It slacks when you slack and grows when you get work done.";
/** Shots that show the character on its own. */
const CAST = [3, 5, 6].map(shotStill);
const PICTURES: DraftAttachment = {
  id: "character-pictures",
  kind: "images",
  use: "product",
  name: "3 images of the character",
  note: "",
  pictures: CAST.map((data) => ({ id: data, data })),
  state: "ready",
};
const nothing = () => undefined;

function stepsAt(moment: number): Step[] {
  const state = (from: number, to: number): Step["state"] => (moment < from ? "waiting" : moment < to ? "working" : "done");
  return [
    { label: "Looking at your images", state: state(at("looking"), at("planning")) },
    { label: "Planning the shots", state: state(at("planning"), at("checking")) },
    { label: "Checking for problems", state: state(at("checking"), LAST) },
  ];
}

const shotAt = (time: number) => SHOTS.findLastIndex((shot) => shot.at <= time + 0.05);

export function ProcessDemo() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const player = useRef<VideoHandle>(null);
  const near = useNear(root);
  const seen = useNear(stage, "-25% 0px");
  const calm = useReducedMotion();
  const [now, setNow] = useState(0);
  const [planned, setPlanned] = useState(0);
  const [round, setRound] = useState(0);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Preview");
  /** The shot on screen, or -1 before the film has started. */
  const [current, setCurrent] = useState(-1);
  // With reduced motion there are only two states: ready to send, and finished.
  const moment = calm ? (now >= at("sent") ? LAST : at("words")) : now;
  const waiting = moment === at("words");
  const ready = moment >= LAST;
  const sent = moment >= at("sent");
  const shots = moment > at("shots") ? SHOTS.length : planned;

  useEffect(() => {
    if (!seen || calm || now >= LAST || now === at("words")) return;
    const timer = window.setTimeout(() => setNow((n) => n + 1), SCRIPT[now].stay);
    return () => window.clearTimeout(timer);
  }, [seen, calm, now]);

  // The shots arrive one by one.
  useEffect(() => {
    if (now !== at("shots") || planned >= SHOTS.length) return;
    const timer = window.setTimeout(() => setPlanned((n) => n + 1), 190);
    return () => window.clearTimeout(timer);
  }, [now, planned]);

  const jump = (index: number) => {
    setTab("Preview");
    player.current?.playAt(SHOTS[index].at);
  };

  return (
    <section ref={root} id="process" className="relative mx-auto w-full max-w-[1440px] px-4 pt-24 sm:px-8 lg:-scroll-mt-20 lg:px-12 lg:pt-36">
      <div className="absolute top-14 hidden lg:block" style={{ left: "56%" }}>
        <WatchingSticker look="build" width={150} tilt={-7} peel keep="build" />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <h2 className="section-title">Watch a film get made</h2>
        <Button
          variant="secondary"
          size="m"
          onClick={() => {
            setNow(0);
            setPlanned(0);
            setCurrent(-1);
            setRound((n) => n + 1);
            setTab("Preview");
          }}
        >
          Replay
        </Button>
      </div>

      <div ref={stage} className="mt-8 grid overflow-hidden rounded-xl border border-line lg:mt-12 lg:h-[690px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="flex min-h-0 flex-col gap-5 p-4 sm:p-6">
          <p className="text-base text-ink-2">Example</p>
          <div inert className="flex min-h-0 flex-1 flex-col gap-5 overflow-hidden">
            {sent && <YourMessage text={WORDS} attachments={[PICTURES]} />}
            {moment >= at("looking") && (
              <LabMessage working={!ready}>
                <ProgressLines steps={stepsAt(moment)} />
                {moment < at("shots") && (
                  <ul className="mt-3 flex gap-3">
                    {CAST.map((src) => (
                      <li key={src} className="min-w-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="" className="aspect-video w-32 rounded-md border border-line object-cover" />
                      </li>
                    ))}
                  </ul>
                )}
              </LabMessage>
            )}
            {shots > 0 && (
              <Card className="flex-none overflow-hidden sm:ml-11">
                <h3 className="px-4 py-2 text-lg tracking-[-0.02em]">Storyboard</h3>
                <ol>
                  {SHOTS.slice(0, Math.min(shots, SHORT)).map((shot, i) => (
                    <li key={shot.at} className="flex items-center gap-3 border-t border-line px-4 py-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={shotStill(i)} alt="" className="aspect-video w-[72px] flex-none rounded-md object-cover" />
                      <span className="min-w-0 flex-1 leading-snug font-medium">{shot.text}</span>
                      <span className="text-base tabular-nums">{shotSeconds(i).toFixed(1)} s</span>
                    </li>
                  ))}
                </ol>
                {shots > SHORT && <p className="border-t border-line px-4 py-2 text-base text-ink-2">and {shots - SHORT} more</p>}
              </Card>
            )}
          </div>
          {waiting && (
            <div aria-hidden className="note pointer-events-none -mb-3 flex items-end justify-end gap-1 pr-3">
              <span className="-rotate-3">press send</span>
              <svg viewBox="0 0 40 48" className="h-10 w-8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 8c16-3 25 8 25 31" />
                <path d="M21 31c3 4 5 7 8 10 2-4 4-7 7-10" />
              </svg>
            </div>
          )}
          {!sent && (
            <Composer
              sendOnly
              text={moment >= at("words") ? WORDS : ""}
              onText={nothing}
              style="custom"
              onStyle={nothing}
              format="16:9"
              onFormat={nothing}
              attachments={moment >= at("pictures") ? [PICTURES] : []}
              onAttachment={nothing}
              onRemove={nothing}
              onRemovePicture={nothing}
              onFiles={nothing}
              onLink={nothing}
              working={false}
              onSend={() => waiting && setNow(at("sent"))}
              onStop={nothing}
            />
          )}
        </div>

        <div className="flex min-h-0 min-w-0 flex-col border-t border-line bg-surface p-4 sm:p-6 lg:border-t-0 lg:border-l">
          <Tabs id="example" label="Example" tabs={TABS} value={tab} onChange={setTab} />
          <div role="tabpanel" id="example-panel" aria-labelledby={`example-tab-${tab}`} className="mt-3 flex min-h-0 flex-1 flex-col">
            {/* The film stays mounted behind the other tabs, so it keeps its place. */}
            <div className={tab === "Preview" ? "" : "hidden"}>
              <div className="overflow-hidden rounded-xl border border-line">
                {near && ready ? (
                  <VideoPlayer key={round} ref={player} clip={CHARACTER} autoPlay={!calm} onTime={(time) => setCurrent(shotAt(time))} />
                ) : shots > 0 ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={shotStill(shots - 1)} alt="" className="block aspect-video w-full object-cover" />
                ) : (
                  <div className="grid aspect-video place-items-center px-6">
                    <p className="text-center text-ink-2">{waiting ? "Press Send, and the film appears here." : "The film appears here."}</p>
                  </div>
                )}
              </div>
              <p aria-live="off" className="mt-4 text-base text-ink-2">
                {current >= 0 && ready
                  ? `Shot ${current + 1} of ${SHOTS.length}. ${SHOTS[current].note}.`
                  : shots > 0
                    ? "The storyboard comes first. Nothing renders until you say so."
                    : "A few pictures and a sentence are enough to begin."}
              </p>
            </div>

            {tab === "Storyboard" && (
              <div className="scroll-thin max-h-[560px] min-h-0 overflow-y-auto rounded-xl border border-line lg:max-h-none">
                {shots > 0 ? (
                  <ol>
                    {SHOTS.slice(0, shots).map((shot, i) => (
                      <li key={shot.at} className="border-line not-first:border-t">
                        <button
                          type="button"
                          disabled={!ready}
                          data-tap="snap"
                          aria-label={`Play shot ${i + 1}: ${shot.text}`}
                          onClick={() => jump(i)}
                          className={`press flex w-full items-center gap-4 px-3 py-3 text-left enabled:hover:bg-ground sm:px-4 ${i === current ? "bg-ground" : ""}`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={shotStill(i)} alt="" loading="lazy" className="aspect-video w-24 flex-none rounded-md object-cover sm:w-32" />
                          <span className="min-w-0 flex-1">
                            <span className="block leading-snug font-medium">{shot.text}</span>
                            <span className="mt-0.5 block text-base leading-snug text-ink-2">{shot.note}</span>
                          </span>
                          <span className="text-base tabular-nums">{shotSeconds(i).toFixed(1)} s</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="grid min-h-56 place-items-center px-6 text-ink-2">The shots appear here, one by one.</p>
                )}
              </div>
            )}
            {tab === "Brand" && (
              <div className="scroll-thin max-h-[560px] min-h-0 overflow-y-auto pr-1 pb-1 lg:max-h-none">
                <ExampleBrand pictures={sent ? CAST : []} />
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
