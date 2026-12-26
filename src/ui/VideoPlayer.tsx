"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { clockText } from "@/film/timing";
import { IconButton } from "./Button";
import { Pause, Play, Volume2, VolumeX } from "./icons";
import { usePreferences } from "./preferences";

/** One video in public/video: `name.av1.mp4`, `name.mp4` and a poster in `still/`. */
export interface Clip {
  name: string;
  seconds: number;
  /** What it shows, for people who cannot see it. */
  about: string;
}

const AV1 = 'video/mp4; codecs="av01.0.08M.10"';
let choice: Promise<string> | null = null;

/** AV1 is the smallest, but only where the machine decodes it smoothly. Everything plays H.264. */
function suffix(): Promise<string> {
  choice ??= (async () => {
    try {
      const { supported, smooth, powerEfficient } = await navigator.mediaCapabilities.decodingInfo({
        type: "file",
        video: { contentType: AV1, width: 1920, height: 1080, bitrate: 2_500_000, framerate: 30 },
      });
      return supported && smooth && powerEfficient ? ".av1.mp4" : ".mp4";
    } catch {
      return ".mp4";
    }
  })();
  return choice;
}

export interface VideoHandle {
  play: () => void;
  /** Go to a moment, in seconds, and play from there. */
  playAt: (time: number) => void;
}

interface VideoPlayerProps {
  clip: Clip;
  autoPlay?: boolean;
  loop?: boolean;
  onEnd?: () => void;
  onTime?: (time: number) => void;
  ref?: Ref<VideoHandle>;
}

/** A video with the same controls as the film player. It plays only while it is on screen. */
export function VideoPlayer({ clip, autoPlay = false, loop = false, onEnd, onTime, ref }: VideoPlayerProps) {
  const video = useRef<HTMLVideoElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const sound = usePreferences((s) => s.sound);
  const setPreferences = usePreferences((s) => s.set);
  /** What the person wants. The video itself also stops when it leaves the screen. */
  const [wanted, setWanted] = useState(autoPlay);
  const [visible, setVisible] = useState(false);
  const [playing, setPlaying] = useState(false);
  const report = useRef(onTime);
  useEffect(() => {
    report.current = onTime;
  });

  const show = useCallback(() => {
    const el = video.current;
    if (!el) return;
    if (slider.current) {
      slider.current.value = String(el.currentTime);
      slider.current.setAttribute("aria-valuetext", clockText(el.currentTime));
    }
    if (readout.current) readout.current.textContent = `${clockText(el.currentTime)} / ${clockText(clip.seconds)}`;
    report.current?.(el.currentTime);
  }, [clip.seconds]);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let gone = false;
    void suffix().then((end) => {
      if (!gone) el.src = `/video/${clip.name}${end}`;
    });
    const seen = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.35 });
    seen.observe(el);
    return () => {
      gone = true;
      seen.disconnect();
      // Lets go of the download and the decoder at once.
      el.removeAttribute("src");
      el.load();
    };
  }, [clip.name]);

  const go = wanted && visible;
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (!go) {
      el.pause();
      return;
    }
    const start = () =>
      void el.play().catch((error: DOMException) => {
        // The browser wants a tap first. An interrupted load is not a refusal.
        if (error.name === "NotAllowedError") setWanted(false);
      });
    // Asked again once there is something to show, in case the address was not known yet.
    if (el.getAttribute("src")) start();
    el.addEventListener("loadeddata", start);
    return () => el.removeEventListener("loadeddata", start);
  }, [go]);

  // The slider follows every frame while playing, and rests otherwise.
  useEffect(() => {
    if (!playing) return;
    let frame = requestAnimationFrame(function tick() {
      show();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, show]);

  const play = useCallback(() => {
    const el = video.current;
    if (el?.ended) el.currentTime = 0;
    setWanted(true);
  }, []);
  const playAt = useCallback((time: number) => {
    const el = video.current;
    if (el) el.currentTime = time;
    setWanted(true);
  }, []);
  useImperativeHandle(ref, () => ({ play, playAt }), [play, playAt]);

  const toggle = () => (wanted ? setWanted(false) : play());

  return (
    <div>
      <video
        ref={video}
        poster={`/video/still/${clip.name}-poster.webp`}
        aria-label={clip.about}
        muted={!sound}
        loop={loop}
        playsInline
        disablePictureInPicture
        preload="metadata"
        data-tap="press"
        onClick={toggle}
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onSeeked={show}
        onEnded={() => {
          setWanted(false);
          onEnd?.();
        }}
        className="block aspect-video w-full cursor-pointer bg-ink object-cover"
      />
      <div className="flex items-center gap-x-3 px-2 py-2 sm:px-3">
        <IconButton label={wanted ? "Pause" : "Play"} onClick={toggle}>
          {wanted ? <Pause className="icon" aria-hidden /> : <Play className="icon" aria-hidden />}
        </IconButton>
        <input
          ref={slider}
          type="range"
          min={0}
          max={clip.seconds}
          step={0.01}
          defaultValue={0}
          aria-label="Position in the film"
          className="min-w-16 flex-1"
          onChange={(event) => {
            if (video.current) video.current.currentTime = Number(event.target.value);
          }}
        />
        <span ref={readout} className="text-base tabular-nums">
          0:00 / {clockText(clip.seconds)}
        </span>
        <IconButton label={sound ? "Turn sound off" : "Turn sound on"} aria-pressed={sound} onClick={() => setPreferences({ sound: !sound })}>
          {sound ? <Volume2 className="icon" aria-hidden /> : <VolumeX className="icon" aria-hidden />}
        </IconButton>
      </div>
    </div>
  );
}

