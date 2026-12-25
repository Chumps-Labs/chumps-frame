"use client";

import { useEffect, useRef, useState } from "react";
import { TALLYPORT_PROCESS, TALLYPORT_SCREENS } from "@/api/mock/films";
import type { Step } from "@/api/types";
import { Composer } from "@/dashboard/Composer";
import { LabMessage, ProgressLines, YourMessage } from "@/dashboard/messages";
import { ShotList } from "@/dashboard/ShotList";
import type { DraftAttachment } from "@/dashboard/store";
import { useFilmAssets } from "@/film/assets";
import { Player } from "@/film/Player";
import { Still } from "@/film/Still";
import { Button } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { useReducedMotion } from "@/ui/motion";
import { Tabs } from "@/ui/Tabs";
import { useNear } from "./useNear";

/** One example, played by the real dashboard parts. Each entry is a moment and how long it stays. */
const SCRIPT = [
  { name: "empty", stay: 700 },
  { name: "link", stay: 1100 },
  { name: "words", stay: 1300 },
  { name: "sent", stay: 500 },
  { name: "reading", stay: 1000 },
  { name: "screens", stay: 900 },
  { name: "planning", stay: 500 },
  { name: "shot 1", stay: 380 },
  { name: "shot 2", stay: 380 },
  { name: "shot 3", stay: 380 },
  { name: "shot 4", stay: 500 },
  { name: "checking", stay: 800 },
  { name: "playing", stay: 0 },
] as const;

const at = (name: (typeof SCRIPT)[number]["name"]) => SCRIPT.findIndex((moment) => moment.name === name);
const LAST = SCRIPT.length - 1;
const WORDS = "A launch film for our gate app. Something you could cut out of card.";
const LINK: DraftAttachment = {
  id: "tallyport-link",
  kind: "link",
  use: "product",
  name: "tallyport.example",
  note: "",
  pictures: [],
  state: "ready",
};
const nothing = () => undefined;

function stepsAt(moment: number): Step[] {
  const state = (from: number, to: number): Step["state"] => (moment < from ? "waiting" : moment < to ? "working" : "done");
  return [
    { label: "Reading your link", state: state(at("reading"), at("planning")) },
    { label: "Planning the shots", state: state(at("planning"), at("checking")) },
    { label: "Checking for problems", state: state(at("checking"), LAST) },
  ];
}

export function ProcessDemo() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const near = useNear(root);
  const seen = useNear(stage, "-25% 0px");
  const calm = useReducedMotion();
  const [now, setNow] = useState(0);
  const [round, setRound] = useState(0);
  const assets = useFilmAssets(TALLYPORT_PROCESS, TALLYPORT_SCREENS);
  // With reduced motion the finished state is shown straight away.
  const moment = calm ? LAST : now;

  useEffect(() => {
    if (!seen || calm || now >= LAST) return;
    const timer = window.setTimeout(() => setNow((n) => n + 1), SCRIPT[now].stay);
    return () => window.clearTimeout(timer);
  }, [seen, calm, now]);

  const sent = moment >= at("sent");
  const shots = Math.min(4, Math.max(0, moment - at("planning")));

  return (
    <section ref={root} id="process" className="mx-auto w-full max-w-[1440px] px-4 pt-24 sm:px-8 lg:-scroll-mt-20 lg:px-12 lg:pt-36">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <h2 className="section-title">Watch a film get made</h2>
        <Button
          variant="secondary"
          size="m"
          onClick={() => {
            setNow(0);
            setRound((n) => n + 1);
          }}
        >
          Replay
        </Button>
      </div>

      <div ref={stage} className="mt-8 grid overflow-hidden rounded-xl border border-line lg:mt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
        <div inert className="flex flex-col gap-5 p-4 sm:p-6 lg:h-[660px]">
          <p className="text-base text-ink-2">Example</p>
          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-hidden">
            {sent && <YourMessage text={WORDS} attachments={[LINK]} />}
            {moment >= at("reading") && (
              <LabMessage working={moment < LAST}>
                <ProgressLines steps={stepsAt(moment)} />
                {moment >= at("screens") && moment < at("shot 1") && (
                  <ul className="mt-3 flex gap-3">
                    {Object.values(TALLYPORT_SCREENS).map((src) => (
                      <li key={src}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="" loading="lazy" className="aspect-video w-36 rounded-md border border-line object-cover object-top" />
                      </li>
                    ))}
                  </ul>
                )}
              </LabMessage>
            )}
            {shots > 0 && (
              <Card className="overflow-hidden sm:ml-11">
                <h3 className="px-4 py-2 text-lg tracking-[-0.02em]">Storyboard</h3>
                <ShotList board={TALLYPORT_PROCESS} assets={assets} shown={shots} dense />
              </Card>
            )}
          </div>
          {!sent && (
            <Composer
              text={moment >= at("words") ? WORDS : ""}
              onText={nothing}
              style="build"
              onStyle={nothing}
              format="16:9"
              onFormat={nothing}
              attachments={moment >= at("link") ? [LINK] : []}
              onAttachment={nothing}
              onRemove={nothing}
              onRemovePicture={nothing}
              onFiles={nothing}
              onLink={nothing}
              working={false}
              onSend={nothing}
              onStop={nothing}
            />
          )}
        </div>
        <div className="flex flex-col border-t border-line bg-surface p-4 sm:p-6 lg:border-t-0 lg:border-l">
          <div inert>
            <Tabs id="example" label="Example" tabs={["Preview", "Storyboard", "Brand"]} value="Preview" onChange={nothing} />
          </div>
          <div className="mt-3 overflow-hidden rounded-xl border border-line">
          {near && moment >= LAST ? (
            <Player key={round} board={TALLYPORT_PROCESS} pictures={TALLYPORT_SCREENS} frame="16:9" autoPlay={!calm} />
          ) : shots > 0 ? (
            <Still board={TALLYPORT_PROCESS} index={shots - 1} assets={assets} />
          ) : (
            <div className="grid aspect-video place-items-center px-6">
              <p className="text-ink-2">The film appears here.</p>
            </div>
          )}
          </div>
          <p className="mt-4 text-base text-ink-2">
            {moment >= LAST ? "Tallyport, 11 seconds in Build it." : shots > 0 ? "The storyboard comes first. Nothing renders until you say so." : "One link and one sentence are enough to begin."}
          </p>
        </div>
      </div>
    </section>
  );
}
