import type { HouseStyleId } from "@/presets/styles";

/** Still renders of the same Three.js scene. They load first, and stay if WebGL is missing. */
export const tileArt = (id: HouseStyleId) => `/mascot/icon-${id}.webp`;
export const heroArt = (id: HouseStyleId) => `/mascot/hero-${id}.webp`;

export const STICKER = {
  awake: "/mascot/sticker-awake.webp",
  asleep: "/mascot/sticker-asleep.webp",
  print: "/mascot/sticker-print.webp",
  machine: "/mascot/sticker-machine.webp",
  draw: "/mascot/sticker-draw.webp",
} as const;

/** Where the eyes sit in the awake sticker, as fractions of its size. */
export const AWAKE_EYES = {
  centres: [
    { x: 0.3181, y: 0.4767 },
    { x: 0.5687, y: 0.4662 },
  ],
  radius: 0.086,
};
