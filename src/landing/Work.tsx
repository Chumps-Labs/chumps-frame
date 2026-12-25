"use client";

import { useRef, useState } from "react";
import { TALLYPORT_SCREENS, WORK, type WorkFilm } from "@/api/mock/films";
import { useFilmAssets } from "@/film/assets";
import { Player, type PlayerHandle } from "@/film/Player";
import { Still } from "@/film/Still";
import { STICKER } from "@/mascot/posters";
import { Brackets } from "@/ui/Brackets";
import { Sticker } from "@/ui/Sticker";
import { useNear } from "./useNear";

function Thumb({ film, chosen, onChoose }: { film: WorkFilm; chosen: boolean; onChoose: () => void }) {
  const assets = useFilmAssets(film.board, TALLYPORT_SCREENS);
  return (
    <button type="button" aria-pressed={chosen} onClick={onChoose} data-tap="snap" className="press brackets-host block w-full text-left">
      <Brackets on={chosen} />
      <Still board={film.board} index={0} assets={assets} className="rounded-lg" />
      <span className="mt-1.5 block leading-tight font-medium">{film.use}</span>
    </button>
  );
}

export function Work({ file }: { file?: string }) {
  const root = useRef<HTMLElement>(null);
  const player = useRef<PlayerHandle>(null);
  const near = useNear(root, "160px");
  const [at, setAt] = useState(0);
  const film = WORK[at];

  return (
    <section ref={root} id="work" className="mx-auto w-full max-w-[1440px] scroll-mt-0 px-4 pt-24 sm:px-8 lg:-scroll-mt-20 lg:px-12 lg:pt-36">
      <h2 className="section-title">Films for every launch</h2>
      {/* The film and the list share the full width. The list is sized so both end on the same line. */}
      <div className="relative mt-8 grid gap-6 lg:mt-12 lg:grid-cols-[minmax(0,1fr)_calc(20%-46px)] lg:gap-8">
        <Sticker
          src={STICKER.print}
          width={164}
          tilt={7}
          peel
          className="absolute! -top-36 right-0 hidden md:block"
        />
        <div className="self-start overflow-hidden rounded-xl border border-line bg-surface">
          {near && file && film.use === "Launch" ? (
            <video src={file} controls playsInline preload="metadata" className="block aspect-video w-full bg-ink" />
          ) : near ? (
            <Player key={at} ref={player} board={film.board} pictures={TALLYPORT_SCREENS} frame={film.frame} autoPlay={at > 0} loop={film.use === "Hero loop"} />
          ) : (
            <div className="aspect-video bg-line/40" />
          )}
        </div>
        <ul className="grid grid-cols-2 gap-x-5 gap-y-6 md:grid-cols-4 lg:flex lg:flex-col lg:justify-between lg:gap-3">
          {WORK.map((entry, i) => (
            <li key={entry.use}>
              {near && (
                <Thumb
                  film={entry}
                  chosen={i === at}
                  onChoose={() => {
                    if (i === at) player.current?.play();
                    else setAt(i);
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-8 max-w-[64ch] text-base text-ink-2">
        These play live in your browser, drawn by the same code that makes the file you download. Tallyport is a made-up product we use for examples.
      </p>
    </section>
  );
}
