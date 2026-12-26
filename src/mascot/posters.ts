import type { HouseStyleId } from "@/presets/styles";

/** Still renders of the same Three.js scene. They load first, and stay if WebGL is missing. */
export const tileArt = (id: HouseStyleId) => `/mascot/icon-${id}.webp`;
export const heroArt = (id: HouseStyleId) => `/mascot/hero-${id}.webp`;

/** Die-cut faces with empty eyes, all in one pose, so the pupils fit every style. */
export const faceArt = (id: HouseStyleId, shut = false) => `/mascot/face-${id}${shut ? "-shut" : ""}.webp`;
export const FACE_EYES = {
  centres: [
    { x: 0.2842, y: 0.4601 },
    { x: 0.5897, y: 0.4602 },
  ],
  radius: 0.1,
};
export const pupilOf = (id: HouseStyleId) => ({ print: "#17256f", pour: "#0c3b2f" })[id as string] ?? "#0a0f18";
