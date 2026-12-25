"use client";

import { useState } from "react";
import { BRAND_FILM } from "@/api/mock/films";
import { Player } from "@/film/Player";
import { Mascot } from "@/mascot/Mascot";
import { tileArt } from "@/mascot/posters";
import { HOUSE_STYLES } from "@/presets/styles";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Play } from "@/ui/icons";
import { moveRadio, StyleTile } from "@/ui/StyleTile";
import { StartButton, useChoice } from "./choice";

const NO_PICTURES = {};

export function Hero({ file }: { file?: string }) {
  const { style, pick } = useChoice();
  const [film, setFilm] = useState(false);

  return (
    <section id="top" className="mx-auto flex w-full max-w-[1440px] flex-col px-4 sm:px-8 lg:min-h-[min(calc(100svh-70px),940px)] lg:px-12">
      <div className="grid flex-1 items-center gap-y-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="relative z-10 pt-6 lg:pt-0 lg:pb-4">
          <h1 className="headline">
            <span className="block">Launch films</span>
            <span className="block">in any style</span>
            <span className="block">
              you can name<span className="text-blue">.</span>
            </span>
          </h1>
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
        <Mascot
          style={style}
          className="mx-auto aspect-[1.32] w-full max-w-[520px] lg:aspect-auto lg:h-full lg:min-h-[400px] lg:max-w-none lg:translate-x-4"
        />
      </div>

      <div
        id="directions"
        role="radiogroup"
        aria-label="Style"
        data-loads="tiles"
        onKeyDown={moveRadio}
        className="mt-4 grid grid-cols-3 border-t border-line sm:grid-cols-6 lg:mt-0"
      >
        {HOUSE_STYLES.map((option) => (
          <StyleTile
            key={option.id}
            name={option.name}
            art={tileArt(option.id)}
            bar
            selected={style === option.id}
            onSelect={() => pick(option.id)}
          />
        ))}
      </div>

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
