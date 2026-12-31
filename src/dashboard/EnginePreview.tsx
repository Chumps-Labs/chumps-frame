"use client";

import { useEffect, useRef, useState } from "react";
import type { FileInfo, Version } from "@/api/types";
import { filmSeconds, shotSeconds } from "@/film/timing";
import type { Frame } from "@/film/types";
import { Button, IconButton } from "@/ui/Button";
import { Pause, Play } from "@/ui/icons";
import { Segmented } from "@/ui/Segmented";
import { renderEstimate } from "./estimates";
import { Downloads } from "./Thread";
import { fileKey, framesOf, useStudio } from "./store";

/**
 * An engine film in the preview tab. Before rendering it plays the engine's
 * storyboard frames at their real lengths; after rendering it plays the MP4.
 */
export function EnginePreview({ version, files }: { version: Version; files: FileInfo[] }) {
  const urls = useStudio((s) => s.files);
  const work = useStudio((s) => s.work);
  const syncing = useStudio((s) => s.syncing);
  const studio = useStudio((s) => s.studio);
  const formats = useStudio((s) => framesOf(s.film?.format ?? "16:9").length);
  const { render } = useStudio.getState();
  const board = version.board;
  const ready = files.filter((f) => urls[fileKey(version.id, f.frame)]);
  const [frame, setFrame] = useState<Frame>();
  const file = ready.find((f) => f.frame === frame) ?? ready[0];
  const video = useRef<HTMLVideoElement>(null);
  const [shot, setShot] = useState(0);
  const [playing, setPlaying] = useState(false);
  const current = Math.min(shot, board.shots.length - 1);

  // The storyboard list asks to jump to a shot; the film message asks to play.
  useEffect(() => {
    const jump = (event: Event) => {
      const index = (event as CustomEvent<number>).detail;
      setShot(index);
      setPlaying(false);
      const start = board.shots.slice(0, index).reduce((t, s) => t + shotSeconds(board, s), 0);
      if (video.current) video.current.currentTime = start + shotSeconds(board, board.shots[index]) * 0.6;
    };
    const play = () => {
      if (video.current) void video.current.play().catch(() => {});
      else setPlaying(true);
    };
    window.addEventListener("show-shot", jump);
    window.addEventListener("play-film", play);
    return () => {
      window.removeEventListener("show-shot", jump);
      window.removeEventListener("play-film", play);
    };
  }, [board]);

  // The storyboard slideshow holds each frame for its shot's length.
  useEffect(() => {
    if (!playing || file) return;
    const timer = window.setTimeout(
      () => {
        if (current + 1 >= board.shots.length) {
          setPlaying(false);
          setShot(0);
        } else setShot(current + 1);
      },
      shotSeconds(board, board.shots[current]) * 1000,
    );
    return () => window.clearTimeout(timer);
  }, [playing, current, board, file]);

  const still = board.engine!.stills[board.shots[current]?.id];

  return (
    <div className="grid gap-4">
      <div className="overflow-hidden rounded-xl border border-line bg-ink">
        {file ? (
          <video
            key={urls[fileKey(version.id, file.frame)]}
            ref={video}
            src={urls[fileKey(version.id, file.frame)]}
            controls
            playsInline
            preload="metadata"
            className="block max-h-[60vh] w-full"
          />
        ) : still ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={still} alt={`Shot ${current + 1}`} className="block max-h-[60vh] w-full object-contain" />
        ) : (
          <div className="aspect-video" />
        )}
      </div>
      {ready.length > 1 && (
        <Segmented label="Shape" options={ready.map((f) => ({ value: f.frame, label: f.frame }))} value={file.frame} onChange={setFrame} />
      )}
      {!file && (
        <div className="flex items-center gap-2">
          <IconButton label={playing ? "Pause the storyboard" : "Play the storyboard"} onClick={() => setPlaying((p) => !p)}>
            {playing ? <Pause className="icon" aria-hidden /> : <Play className="icon" aria-hidden />}
          </IconButton>
          <span className="text-base text-ink-2 tabular-nums">
            Shot {current + 1} of {board.shots.length}. Storyboard frames; motion and sound come with the render.
          </span>
        </div>
      )}
      <p>
        <span className="font-medium">{board.name}</span>, {Math.round(filmSeconds(board))} seconds.{" "}
        {syncing && <span className="text-ink-2">Redrawing your edits…</span>}
      </p>
      {file ? (
        <Downloads version={version} files={ready} />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" size="m" data-tap="shutter" disabled={Boolean(work) || syncing} onClick={() => render()}>
            Render the film
          </Button>
          <Button variant="quiet" size="m" disabled={Boolean(work) || syncing} onClick={() => render(true)}>
            Quick draft
          </Button>
          <p className="w-full text-base text-ink-2">{renderEstimate(studio, filmSeconds(board), formats)}</p>
        </div>
      )}
    </div>
  );
}
