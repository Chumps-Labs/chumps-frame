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
    if (!c || !assets) return;
    paintFilm(c, 480, 270, board, restTime(board, index), assets);
  }, [board, index, assets]);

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
