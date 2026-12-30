"use client";

import { useRef, useState } from "react";
import { WatchingSticker } from "@/mascot/WatchingSticker";
import { Brackets } from "@/ui/Brackets";
import { useReducedMotion } from "@/ui/motion";
import { VideoPlayer, type VideoHandle } from "@/ui/VideoPlayer";
import { WORK, type WorkClip } from "./clips";
import { useNear } from "@/ui/useNear";

function Choice({ clip, chosen, onChoose }: { clip: WorkClip; chosen: boolean; onChoose: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onChoose}
      data-tap="snap"
      className="press brackets-host block w-full text-left lg:flex lg:items-center lg:gap-3 xl:gap-4"
    >
      <Brackets on={chosen} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/video/still/${clip.name}.webp`}
        alt=""
        width={480}
        height={270}
        loading="lazy"
        className="aspect-video w-full rounded-lg object-cover lg:w-[92px] lg:flex-none xl:w-[132px]"
      />
      <span className="mt-2 block leading-tight lg:mt-0">
        <span className="block font-medium">{clip.use}</span>
        <span className="mt-1 block text-[15px] leading-snug text-ink-2 lg:hidden xl:block">{clip.makes}</span>
      </span>
    </button>
  );
}

export function Work() {
  const root = useRef<HTMLElement>(null);
  const player = useRef<VideoHandle>(null);
  const near = useNear(root, "300px");
  const calm = useReducedMotion();
  const [at, setAt] = useState(0);
  const [chosen, setChosen] = useState(false);
  const clip = WORK[at];
  const last = at === WORK.length - 1;

  return (
    <section ref={root} id="work" className="mx-auto w-full max-w-[1440px] scroll-mt-0 px-4 pt-24 sm:px-8 lg:-scroll-mt-20 lg:px-12 lg:pt-36">
      <h2 className="section-title">Films for every launch</h2>
      <div className="relative mt-8 grid gap-6 lg:mt-12 lg:grid-cols-[minmax(0,1fr)_200px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_304px]">
        <div className="absolute -top-40 right-0 hidden md:block">
          <WatchingSticker look="print" width={164} tilt={7} peel keep="print" />
        </div>
        <div className="self-start overflow-hidden rounded-xl border border-line bg-surface">
          {near ? (
            <VideoPlayer
              key={clip.name}
              ref={player}
              clip={clip}
              autoPlay={chosen || !calm}
              loop={last}
              // The clips run on into each other. The last one is made to loop.
              onEnd={() => !calm && setAt((n) => n + 1)}
            />
          ) : (
            <div className="aspect-video bg-line/40" />
          )}
        </div>
        <ul className="later grid grid-cols-2 gap-x-5 gap-y-6 md:grid-cols-3 lg:flex lg:flex-col lg:justify-between lg:gap-2">
          {WORK.map((entry, i) => (
            <li key={entry.name}>
              <Choice
                clip={entry}
                chosen={i === at}
                onChoose={() => {
                  setChosen(true);
                  if (i === at) player.current?.play();
                  else setAt(i);
                }}
              />
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-8 max-w-[64ch] text-base text-ink-2">
        One film, cut six ways. These scenes are from our own Chumps Motion intro. Put your product in its place.
      </p>
    </section>
  );
}
