"use client";

import { useEffect, useRef } from "react";
import { paintFilm, type FilmAssets } from "./render";
import { restTime } from "./timing";
import type { Storyboard } from "./types";

/** One shot as a 16:9 thumbnail. Every thumbnail on the site has this crop. */
export function Still({ board, index, assets, className = "" }: { board: Storyboard; index: number; assets: FilmAssets | null; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current?.getContext("2d", { alpha: false });
    if (!c || !assets || board.engine) return;
    paintFilm(c, 480, 270, board, restTime(board, index), assets);
  }, [board, index, assets]);

  // Engine films show the engine's own frame of the shot.
  if (board.engine) {
    const url = board.engine.stills[board.shots[index]?.id];
    return url ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="" className={`block aspect-video w-full bg-line/40 object-contain ${className}`} />
    ) : (
      <span className={`block aspect-video w-full bg-line/40 ${className}`} />
    );
  }

  return (
    <canvas
      ref={ref}
      width={480}
      height={270}
      aria-hidden
      className={`block aspect-video w-full bg-line/40 ${className}`}
    />
  );
}
