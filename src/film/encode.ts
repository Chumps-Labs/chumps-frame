import { drawFilm, type FilmAssets } from "./render";
import { filmSeconds } from "./timing";
import type { Frame, Storyboard } from "./types";

export interface RenderedFile {
  blob: Blob;
  extension: "mp4" | "webm";
}

interface EncodeJob {
  board: Storyboard;
  frame: Frame;
  assets: FilmAssets;
  sound: AudioBuffer;
  signal: AbortSignal;
  onProgress: (fraction: number) => void;
}

const FPS = 30;
export const FRAME_SIZE: Record<Frame, [number, number]> = { "16:9": [1920, 1080], "9:16": [1080, 1920] };

const stopped = () => new DOMException("Stopped", "AbortError");

/** Draw every frame of the storyboard and pack it with its sound into a real video file. */
export async function encodeFilm(job: EncodeJob): Promise<RenderedFile> {
  const [width, height] = FRAME_SIZE[job.frame];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d", { alpha: false });
  if (!c) throw new Error("This browser cannot draw video frames.");

  if (typeof VideoEncoder !== "undefined") {
    const done = await withEncoder(job, canvas, c);
    if (done) return done;
  }
  return withRecorder(job, canvas, c);
}

async function withEncoder(job: EncodeJob, canvas: HTMLCanvasElement, c: CanvasRenderingContext2D): Promise<RenderedFile | null> {
  const media = await import("mediabunny");
  const { width, height } = canvas;
  const quality = media.QUALITY_HIGH;
  const h264 = await media.getFirstEncodableVideoCodec(["avc"], { width, height, quality });
  const video = h264 ?? (await media.getFirstEncodableVideoCodec(["vp9", "vp8"], { width, height, quality }));
  if (!video) return null;
  const extension = h264 ? "mp4" : "webm";
  const audio = await media.getFirstEncodableAudioCodec(h264 ? ["aac", "opus"] : ["opus"], {
    numberOfChannels: 2,
    sampleRate: job.sound.sampleRate,
    quality,
  });

  const output = new media.Output({
    format: h264 ? new media.Mp4OutputFormat() : new media.WebMOutputFormat(),
    target: new media.BufferTarget(),
  });
  const pictures = new media.CanvasSource(canvas, { codec: video, quality });
  output.addVideoTrack(pictures, { frameRate: FPS });
  const track = audio ? new media.AudioBufferSource({ codec: audio, quality }) : null;
  if (track) output.addAudioTrack(track);

  try {
    await output.start();
    if (track) await track.add(job.sound);
    const frames = Math.max(1, Math.round(filmSeconds(job.board) * FPS));
    let rested = performance.now();
    for (let i = 0; i < frames; i++) {
      if (job.signal.aborted) throw stopped();
      drawFilm(c, width, height, job.board, i / FPS, job.assets);
      await pictures.add(i / FPS, 1 / FPS);
      // Give the page a turn every so often, so it stays usable.
      if (performance.now() - rested > 24) {
        job.onProgress(i / frames);
        await new Promise((resolve) => setTimeout(resolve, 0));
        rested = performance.now();
      }
    }
    await output.finalize();
  } catch (error) {
    if (output.state !== "finalized" && output.state !== "canceled") await output.cancel();
    throw error;
  }
  const { buffer } = output.target;
  if (!buffer) return null;
  return { blob: new Blob([buffer], { type: h264 ? "video/mp4" : "video/webm" }), extension };
}

/** For browsers without a video encoder: play the film once and record it. */
async function withRecorder(job: EncodeJob, canvas: HTMLCanvasElement, c: CanvasRenderingContext2D): Promise<RenderedFile> {
  if (typeof MediaRecorder === "undefined" || !canvas.captureStream) {
    throw new Error("This browser cannot make video files. Chrome, Edge or a recent Safari can.");
  }
  const type = ["video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "video/webm";
  const audio = new AudioContext();
  const source = audio.createBufferSource();
  const out = audio.createMediaStreamDestination();
  source.buffer = job.sound;
  source.connect(out);
  const stream = canvas.captureStream(FPS);
  out.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
  const parts: Blob[] = [];
  recorder.ondataavailable = (event) => parts.push(event.data);
  const total = filmSeconds(job.board);

  try {
    await new Promise<void>((resolve, reject) => {
      recorder.onerror = () => reject(new Error("Recording stopped unexpectedly."));
      recorder.onstop = () => resolve();
      const begin = performance.now();
      const tick = () => {
        if (job.signal.aborted) {
          reject(stopped());
          return;
        }
        const time = (performance.now() - begin) / 1000;
        drawFilm(c, canvas.width, canvas.height, job.board, Math.min(time, total), job.assets);
        job.onProgress(Math.min(1, time / total));
        if (time >= total) recorder.stop();
        else requestAnimationFrame(tick);
      };
      recorder.start();
      source.start();
      tick();
    });
  } finally {
    if (recorder.state !== "inactive") recorder.stop();
    void audio.close();
  }
  return { blob: new Blob(parts, { type }), extension: type.includes("mp4") ? "mp4" : "webm" };
}
