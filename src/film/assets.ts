"use client";

import { useEffect, useMemo, useState } from "react";
import type { Look } from "@/mascot/looks";
import { filmArt } from "@/mascot/posters";
import { HOUSE_STYLES } from "@/presets/styles";
import { kitFor } from "./kits";
import { spriteId, type FilmAssets } from "./render";
import { VOICES } from "./stage";
import type { Storyboard, TypeVoice } from "./types";

const images = new Map<string, Promise<HTMLImageElement | null>>();
const faces = new Map<TypeVoice, Promise<unknown>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  let pending = images.get(src);
  if (!pending) {
    const image = new Image();
    image.src = src;
    pending = image.decode().then(
      () => image,
      () => null,
    );
    images.set(src, pending);
  }
  return pending;
}

function loadVoice(voice: TypeVoice): Promise<unknown> {
  let pending = faces.get(voice);
  if (!pending) {
    const face = VOICES[voice];
    if (face.file) {
      const font = new FontFace(face.family, `url(/fonts/film/${face.file}.woff2)`, { weight: String(face.weight) });
      document.fonts.add(font);
      pending = font.load().catch(() => null);
    } else {
      pending = document.fonts.load(`${face.weight} 40px "${face.family}"`).catch(() => null);
    }
    faces.set(voice, pending);
  }
  return pending;
}

/** Fonts, pictures and mascot art a storyboard needs before its first frame. */
export async function loadAssets(board: Storyboard, pictures: Record<string, string>): Promise<FilmAssets> {
  const voices = new Set<TypeVoice>(["grotesk"]);
  const wanted: [string, string][] = [];
  for (const shot of board.shots) {
    voices.add(kitFor(board, shot.style ?? board.style).voice);
    if (shot.kind === "split") HOUSE_STYLES.forEach((style) => voices.add(kitFor(board, style.id).voice));
    if (shot.screen && pictures[shot.screen]) wanted.push([shot.screen, pictures[shot.screen]]);
    const sprites: Look[] = shot.kind === "split" ? HOUSE_STYLES.map((s) => s.id) : shot.kind === "mascot" ? [shot.style ?? "fur"] : [];
    for (const style of sprites) {
      wanted.push([spriteId(style), filmArt(style)], [spriteId(style, true), filmArt(style, true)]);
    }
  }
  const [loaded] = await Promise.all([
    Promise.all(wanted.map(async ([id, src]) => [id, await loadImage(src)] as const)),
    ...[...voices].map(loadVoice),
  ]);
  const map: FilmAssets["pictures"] = new Map();
  for (const [id, image] of loaded) if (image) map.set(id, image);
  return { pictures: map };
}

/** The same, for components. Returns null until everything is ready. */
export function useFilmAssets(board: Storyboard, pictures: Record<string, string>): FilmAssets | null {
  const key = useMemo(
    () =>
      JSON.stringify([
        board.style,
        board.look,
        board.shots.map((shot) => [shot.kind, shot.style, shot.screen, shot.screen ? pictures[shot.screen]?.length : 0]),
      ]),
    [board, pictures],
  );
  const [ready, setReady] = useState<{ key: string; assets: FilmAssets } | null>(null);

  useEffect(() => {
    let current = true;
    void loadAssets(board, pictures).then((assets) => {
      if (current) setReady({ key, assets });
    });
    return () => {
      current = false;
    };
    // The key already covers everything in the board that changes what is loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Keep drawing with the last set while a new one loads, so edits never flash.
  return ready?.assets ?? null;
}
