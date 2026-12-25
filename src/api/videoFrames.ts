import { newId, PlainError, type PictureRef } from "./types";

/** Pictures are prepared in the browser: scaled down, or taken out of a video as still frames. */

export const FRAME_COUNT = 6;
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const LONGEST = 1280;

const VIDEO = /\.(?:mp4|webm|mov|m4v)$/i;
const IMAGE = /\.(?:png|jpe?g|webp|gif|avif)$/i;

export const isVideo = (file: File) => /^video\/(?:mp4|webm|quicktime|x-m4v)$/.test(file.type) || (!file.type && VIDEO.test(file.name));
export const isImage = (file: File) => /^image\/(?:png|jpeg|webp|gif|avif)$/.test(file.type) || (!file.type && IMAGE.test(file.name));

function toPicture(source: CanvasImageSource, width: number, height: number): PictureRef {
  const scale = Math.min(1, LONGEST / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const c = canvas.getContext("2d");
  if (!c) throw new PlainError("This browser could not read that picture.");
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.drawImage(source, 0, 0, canvas.width, canvas.height);
  return { id: newId(), data: canvas.toDataURL("image/jpeg", 0.84) };
}

export async function readImage(file: File): Promise<PictureRef> {
  if (file.size > MAX_IMAGE_BYTES) throw new PlainError(`${file.name} is over 25 MB. Try a smaller copy.`);
  try {
    const bitmap = await createImageBitmap(file);
    const picture = toPicture(bitmap, bitmap.width, bitmap.height);
    bitmap.close();
    return picture;
  } catch (error) {
    throw error instanceof PlainError ? error : new PlainError(`${file.name} could not be opened as an image.`);
  }
}

/** Share images can be several megabytes. Keep a copy the size of the others. */
export async function shrinkPicture(data: string): Promise<PictureRef> {
  try {
    const image = new Image();
    image.src = data;
    await image.decode();
    return toPicture(image, image.naturalWidth, image.naturalHeight);
  } catch {
    return { id: newId(), data };
  }
}

function once(video: HTMLVideoElement, event: string, patience: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (act: () => void) => () => {
      window.clearTimeout(timer);
      video.removeEventListener(event, good);
      video.removeEventListener("error", bad);
      signal.removeEventListener("abort", stop);
      act();
    };
    const good = finish(resolve);
    const bad = finish(() => reject(new Error("decode")));
    const stop = finish(() => reject(new DOMException("Stopped", "AbortError")));
    const timer = window.setTimeout(bad, patience);
    video.addEventListener(event, good);
    video.addEventListener("error", bad);
    signal.addEventListener("abort", stop);
  });
}

/** Six evenly spaced frames. The sound is not read. */
export async function readFrames(file: File, signal: AbortSignal): Promise<PictureRef[]> {
  if (file.size > MAX_VIDEO_BYTES) throw new PlainError(`${file.name} is over 200 MB. Trim it, or upload screenshots.`);
  const address = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    const ready = once(video, "loadeddata", 15000, signal);
    video.src = address;
    await ready;
    if (!video.videoWidth) throw new Error("decode");
    if (!Number.isFinite(video.duration)) {
      // Recorded webm files only learn their length once you ask for the end.
      const known = once(video, "durationchange", 6000, signal);
      video.currentTime = 1e7;
      await known;
    }
    const frames: PictureRef[] = [];
    for (let i = 0; i < FRAME_COUNT; i++) {
      const landed = once(video, "seeked", 8000, signal);
      video.currentTime = (video.duration * (i + 0.5)) / FRAME_COUNT;
      await landed;
      frames.push(toPicture(video, video.videoWidth, video.videoHeight));
    }
    return frames;
  } catch (error) {
    if (signal.aborted || error instanceof PlainError) throw error;
    throw new PlainError("This browser cannot open that video. Export it as an H.264 mp4 or a webm, or upload screenshots instead.");
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(address);
  }
}

const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/** The main colours of some reference pictures, most common first. */
export async function readColours(pictures: PictureRef[]): Promise<string[]> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 40;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) return [];
  const bins = new Map<string, { n: number; r: number; g: number; b: number }>();
  for (const picture of pictures.slice(0, 6)) {
    const image = new Image();
    image.src = picture.data;
    try {
      await image.decode();
    } catch {
      continue;
    }
    c.drawImage(image, 0, 0, 40, 40);
    const { data } = c.getImageData(0, 0, 40, 40);
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      const key = `${r >> 5},${g >> 5},${b >> 5}`;
      const bin = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
      bin.n++;
      bin.r += r;
      bin.g += g;
      bin.b += b;
      bins.set(key, bin);
    }
  }
  const picked: { r: number; g: number; b: number }[] = [];
  for (const bin of [...bins.values()].sort((a, b) => b.n - a.n)) {
    const colour = { r: bin.r / bin.n, g: bin.g / bin.n, b: bin.b / bin.n };
    const apart = picked.every((p) => Math.hypot(p.r - colour.r, p.g - colour.g, p.b - colour.b) > 62);
    if (apart) picked.push(colour);
    if (picked.length === 5) break;
  }
  return picked.map((p) => hex(p.r, p.g, p.b));
}
