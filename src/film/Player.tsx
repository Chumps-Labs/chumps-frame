"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { IconButton } from "@/ui/Button";
import { Pause, Play, Volume2, VolumeX } from "@/ui/icons";
import { usePreferences } from "@/ui/preferences";
import { Segmented } from "@/ui/Segmented";
import { audioContext } from "@/ui/sound";
import { useFilmAssets } from "./assets";
import { paintFilm } from "./render";
import { renderSound } from "./sound";
import { clockText, filmSeconds, restTime } from "./timing";
import type { Frame, Storyboard } from "./types";

const scores = new WeakMap<Storyboard, Promise<AudioBuffer>>();

function scoreFor(board: Storyboard): Promise<AudioBuffer> {
  let pending = scores.get(board);
  if (!pending) scores.set(board, (pending = renderSound(board)));
  return pending;
}

export interface PlayerHandle {
  play: () => void;
  /** Stop on a moment, in seconds. */
  showAt: (time: number) => void;
}

interface PlayerProps {
  board: Storyboard;
  pictures: Record<string, string>;
  frame: Frame;
  /** Formats to switch between. Leave out for a single format. */
  frames?: Frame[];
  onFrame?: (frame: Frame) => void;
  autoPlay?: boolean;
  loop?: boolean;
  /** Give vertical films more height than a 16:9 box would. */
  tall?: boolean;
  controls?: boolean;
  onEnd?: () => void;
  ref?: Ref<PlayerHandle>;
}

/** Plays a storyboard live, frame by frame, with the same drawing code that makes the file. */
export function Player({
  board,
  pictures,
  frame,
  frames,
  onFrame,
  autoPlay = false,
  loop = false,
  tall = false,
  controls = true,
  onEnd,
  ref,
}: PlayerProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const assets = useFilmAssets(board, pictures);
  const sound = usePreferences((s) => s.sound);
  const setPreferences = usePreferences((s) => s.set);
  const [playing, setPlaying] = useState(autoPlay);
  const total = filmSeconds(board);

  // The clock lives outside React. `touched` is false until the first play or seek.
  const clock = useRef({ time: 0, touched: autoPlay });
  const latest = useRef({ board, assets, frame, total, loop, onEnd });
  useEffect(() => {
    latest.current = { board, assets, frame, total, loop, onEnd };
  });

  const paint = useCallback(() => {
    const view = canvas.current;
    const c = view?.getContext("2d", { alpha: false });
    const now = latest.current;
    if (!view || !c || !now.assets) return;
    const { time, touched } = clock.current;
    paintFilm(c, view.width, view.height, now.board, touched ? time : restTime(now.board, 0), now.assets);
    if (slider.current) {
      slider.current.value = String(time);
      slider.current.setAttribute("aria-valuetext", clockText(time));
    }
    if (readout.current) readout.current.textContent = `${clockText(time)} / ${clockText(now.total)}`;
  }, []);

  useEffect(() => {
    const view = canvas.current;
    if (!view) return;
    const fit = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.min(frame === "16:9" ? 1920 : 1080, Math.round(view.clientWidth * ratio));
      if (width < 2) return;
      const height = Math.round(frame === "16:9" ? (width * 9) / 16 : (width * 16) / 9);
      if (view.width !== width || view.height !== height) {
        view.width = width;
        view.height = height;
      }
      paint();
    };
    fit();
    const sizes = new ResizeObserver(fit);
    sizes.observe(view);
    return () => sizes.disconnect();
  }, [frame, paint]);

  useEffect(() => {
    clock.current.time = Math.min(clock.current.time, total);
    paint();
  }, [board, assets, total, paint]);

  useEffect(() => {
    if (!playing || !assets) return;
    let request = 0;
    let last = 0;
    const tick = (now: number) => {
      const state = clock.current;
      const film = latest.current;
      // A long gap means the tab was asleep, not that the film moved on.
      const passed = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      state.time += passed;
      if (state.time >= film.total) {
        if (film.loop) {
          state.time %= film.total;
        } else {
          state.time = film.total;
          paint();
          setPlaying(false);
          film.onEnd?.();
          return;
        }
      }
      paint();
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    const sleep = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener("visibilitychange", sleep);
    return () => {
      cancelAnimationFrame(request);
      document.removeEventListener("visibilitychange", sleep);
    };
  }, [playing, assets, paint]);

  const [seeks, setSeeks] = useState(0);
  useEffect(() => {
    if (!playing || !sound || !assets) return;
    let source: AudioBufferSourceNode | null = null;
    let stopped = false;
    void scoreFor(board).then((buffer) => {
      if (stopped) return;
      const audio = audioContext();
      source = audio.createBufferSource();
      source.buffer = buffer;
      source.loop = loop;
      source.connect(audio.destination);
      source.start(0, Math.min(clock.current.time, buffer.duration));
    });
    return () => {
      stopped = true;
      source?.stop();
      source?.disconnect();
    };
  }, [playing, sound, board, assets, loop, seeks]);

  const play = useCallback(() => {
    const state = clock.current;
    state.touched = true;
    if (state.time >= latest.current.total - 0.05) state.time = 0;
    setPlaying(true);
  }, []);

  const showAt = useCallback(
    (time: number) => {
      clock.current = { time: Math.max(0, Math.min(time, latest.current.total)), touched: true };
      setPlaying(false);
      paint();
    },
    [paint],
  );

  useImperativeHandle(ref, () => ({ play, showAt }), [play, showAt]);

  const wide = frame === "16:9";
  return (
    <div>
      <div
        className={`relative w-full overflow-hidden ${wide ? "aspect-video" : tall ? "h-[min(62dvh,680px)] bg-line/40" : "aspect-video bg-line/40"}`}
      >
        <canvas
          ref={canvas}
          role="img"
          data-tap="press"
          aria-label={`Film for ${board.name}`}
          onClick={() => (playing ? setPlaying(false) : play())}
          className={`absolute cursor-pointer ${wide ? "inset-0 size-full" : "top-0 left-1/2 aspect-[9/16] h-full max-w-full -translate-x-1/2"}`}
        />
      </div>
      {controls && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 py-2 sm:px-3">
          <IconButton label={playing ? "Pause" : "Play"} onClick={() => (playing ? setPlaying(false) : play())}>
            {playing ? <Pause className="icon" aria-hidden /> : <Play className="icon" aria-hidden />}
          </IconButton>
          <input
            ref={slider}
            type="range"
            min={0}
            max={total}
            step={0.01}
            defaultValue={0}
            aria-label="Position in the film"
            className="min-w-24 flex-1"
            onChange={(event) => {
              clock.current = { time: Number(event.target.value), touched: true };
              setSeeks((n) => n + 1);
              paint();
            }}
          />
          <span ref={readout} className="text-base tabular-nums">
            0:00 / {clockText(total)}
          </span>
          <IconButton
            label={sound ? "Turn sound off" : "Turn sound on"}
            aria-pressed={sound}
            onClick={() => setPreferences({ sound: !sound })}
          >
            {sound ? <Volume2 className="icon" aria-hidden /> : <VolumeX className="icon" aria-hidden />}
          </IconButton>
          {frames && frames.length > 1 && onFrame && (
            <Segmented
              label="Format"
              value={frame}
              onChange={onFrame}
              options={frames.map((value) => ({ value, label: value }))}
            />
          )}
        </div>
      )}
    </div>
  );
}
