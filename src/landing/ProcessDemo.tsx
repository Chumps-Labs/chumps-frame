"use client";

import { useEffect, useRef, useState } from "react";
import { TALLYPORT_PROCESS, TALLYPORT_SCREENS } from "@/api/mock/films";
import type { Step } from "@/api/types";
import { BrandFields } from "@/dashboard/BrandFields";
import { Composer } from "@/dashboard/Composer";
import { LabMessage, ProgressLines, YourMessage } from "@/dashboard/messages";
import { ShotList } from "@/dashboard/ShotList";
import type { DraftAttachment } from "@/dashboard/store";
import { useFilmAssets } from "@/film/assets";
import { Player, type PlayerHandle } from "@/film/Player";
import { Still } from "@/film/Still";
import { filmSeconds, restTime } from "@/film/timing";
import { styleName } from "@/presets/styles";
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
const TABS = ["Preview", "Storyboard", "Brand"] as const;
const SCREENS = Object.entries(TALLYPORT_SCREENS).map(([id, data]) => ({ id, data }));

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
  const [tab, setTab] = useState<(typeof TABS)[number]>("Preview");
  /** The visitor's own copy of the example. Edits show in the film at once. */
  const [board, setBoard] = useState(TALLYPORT_PROCESS);
  const [picked, setPicked] = useState<number | null>(null);
  const player = useRef<PlayerHandle>(null);
  const assets = useFilmAssets(board, TALLYPORT_SCREENS);
  // With reduced motion the finished state is shown straight away.
  const moment = calm ? LAST : now;

  useEffect(() => {
    if (!seen || calm || now >= LAST) return;
    const timer = window.setTimeout(() => setNow((n) => n + 1), SCRIPT[now].stay);
    return () => window.clearTimeout(timer);
  }, [seen, calm, now]);

  const ready = moment >= LAST;

  // A shot picked in the storyboard is shown once the player is back.
  useEffect(() => {
    if (tab === "Preview" && picked !== null) player.current?.showAt(restTime(board, picked));
    // Later edits must not move the film.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, picked]);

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
            setTab("Preview");
            setPicked(null);
            setBoard(TALLYPORT_PROCESS);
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
                <ShotList board={board} assets={assets} shown={ready ? undefined : shots} dense />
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
          <Tabs id="example" label="Example" tabs={TABS} value={tab} onChange={setTab} />
          <div role="tabpanel" id="example-panel" aria-labelledby={`example-tab-${tab}`} className="mt-3 min-h-0">
            {tab === "Preview" && (
              <div className="overflow-hidden rounded-xl border border-line">
                {near && ready ? (
                  <Player key={round} ref={player} board={board} pictures={TALLYPORT_SCREENS} frame="16:9" autoPlay={!calm && picked === null} />
                ) : shots > 0 ? (
                  <Still board={board} index={shots - 1} assets={assets} />
                ) : (
                  <div className="grid aspect-video place-items-center px-6">
                    <p className="text-ink-2">The film appears here.</p>
                  </div>
                )}
              </div>
            )}
            {tab === "Storyboard" && (
              <div className="scroll-thin max-h-[540px] overflow-y-auto rounded-xl border border-line [&_li:first-child]:border-t-0">
                {shots > 0 ? (
                  <ShotList
                    board={board}
                    assets={assets}
                    shown={ready ? undefined : shots}
                    onEdit={ready ? setBoard : undefined}
                    onPick={(index) => {
                      setPicked(index);
                      setTab("Preview");
                    }}
                  />
                ) : (
                  <p className="grid min-h-56 place-items-center px-6 text-ink-2">The shots appear here, one by one.</p>
                )}
              </div>
            )}
            {tab === "Brand" && (
              <div className="scroll-thin max-h-[540px] overflow-y-auto pr-1 pb-1">
                <BrandFields board={board} screens={sent && moment >= at("screens") ? SCREENS : []} locked={!ready} onEdit={setBoard} />
              </div>
            )}
          </div>
          {tab === "Preview" && (
            <p className="mt-4 text-base text-ink-2">
              {ready
                ? `${board.name}, ${Math.round(filmSeconds(board))} seconds in ${styleName(board.style)}. Open Storyboard or Brand to change it.`
                : shots > 0
                  ? "The storyboard comes first. Nothing renders until you say so."
                  : "One link and one sentence are enough to begin."}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
