"use client";

import { useCallback, useRef, useState } from "react";
import { BRAND_FILM } from "@/api/mock/films";
import { Player } from "@/film/Player";
import { Mascot } from "@/mascot/Mascot";
import type { Wave } from "@/mascot/wave";
import { HOUSE_STYLES, type HouseStyleId } from "@/presets/styles";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Play } from "@/ui/icons";
import { StartButton, useChoice } from "./choice";
import { HeroHeading } from "./HeroHeading";
import { HeroWave } from "./HeroWave";

const NO_PICTURES = {};

/** A handwritten nudge above the mascot, with an arrow to it. */
function DoubleTapNote() {
  return (
    <div aria-hidden className="note pointer-events-none absolute top-[calc(50cqh-min(50cqh,39.4cqw)-36px)] right-[3%] flex -rotate-6 items-start lg:right-[5%]">
      <svg viewBox="0 0 64 56" className="mt-3.5 mr-1 h-9 w-10 lg:h-12 lg:w-14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M60 7C40 4 19 15 11 46" />
        <path d="M3 34c2 5 5 9 8 13 4-4 9-6 14-8" />
      </svg>
      <span>double tap</span>
    </div>
  );
}

export function Hero({ file }: { file?: string }) {
  const { style, pick } = useChoice();
  const [film, setFilm] = useState(false);
  const hero = useRef<HTMLElement>(null);
  /** What the heading wears. It changes when the wave starts, not when the tap lands. */
  const [look, setLook] = useState<{ now: HouseStyleId; before: HouseStyleId | null; wave: Wave | null }>({ now: style, before: null, wave: null });
  const change = useCallback((id: HouseStyleId, wave: Wave | null) => setLook((was) => ({ now: id, before: wave && was.now, wave })), []);
  const settle = useCallback(() => setLook((was) => ({ now: was.now, before: null, wave: null })), []);
  const next = () => pick(HOUSE_STYLES[(HOUSE_STYLES.findIndex((option) => option.id === style) + 1) % HOUSE_STYLES.length].id);

  return (
    <section ref={hero} id="top" className="relative mx-auto flex w-full max-w-[1440px] flex-col px-4 sm:px-8 lg:min-h-[min(calc(100svh-70px),940px)] lg:px-12">
      <div className="grid flex-1 items-center gap-y-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="relative z-10 pt-6 lg:pt-0 lg:pb-4">
          <HeroHeading style={look.now} before={look.before} />
          <p className="mt-5 max-w-[42ch] text-[17px] text-ink-2 lg:mt-6 lg:text-[18px]">
            Directed motion graphics, kinetic typography, 2D and 3D, and sound designed around your story.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3 lg:mt-8">
            <StartButton />
            <Button variant="secondary" onClick={() => setFilm(true)}>
              <Play className="icon -ml-1" aria-hidden />
              Watch the film
            </Button>
          </div>
        </div>
        <div className="relative mx-auto mt-10 [container-type:size] aspect-[1.32] w-full max-w-[520px] lg:mt-0 lg:aspect-auto lg:h-full lg:min-h-[400px] lg:max-w-none">
          <Mascot style={style} onNext={next} onWave={change} className="size-full" />
          <DoubleTapNote />
        </div>
      </div>

      {look.wave && <HeroWave wave={look.wave} hero={hero} onDone={settle} />}

      <Dialog open={film} onClose={() => setFilm(false)} title="Chumps Motion Lab" className="max-w-[1040px]">
        {file ? (
          <video src={file} controls autoPlay playsInline className="block aspect-video w-full bg-ink" />
        ) : (
          <Player board={BRAND_FILM} pictures={NO_PICTURES} frame="16:9" autoPlay />
        )}
      </Dialog>
    </section>
  );
}
