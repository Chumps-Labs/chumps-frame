import type { PickedStyleId } from "@/presets/styles";
import type { Look } from "./looks";

/** Browsers keep these pictures for a year. Raise this when they are drawn again, so everyone gets the new ones. */
const DRAWN = 6;
const art = (name: string) => `/mascot/${name}.webp?v=${DRAWN}`;

/** Still renders of the same Three.js scene. They load first, and stay if WebGL is missing. */
export const tileArt = (id: PickedStyleId) => art(`icon-${id}`);
export const heroArt = (look: Look) => art(`hero-${look}`);
/** The hero picture again, for phones: smaller, and in a lighter format. */
export const heroSmall = (look: Look) => `/mascot/hero-${look}-small.avif?v=${DRAWN}`;
export const filmArt = (look: Look, shut = false) => art(`film-${look}${shut ? "-shut" : ""}`);
/** Die-cut faces with empty eyes. The page draws the pupils, so they can move. */
export const faceArt = (look: Look, shut = false) => art(`face-${look}${shut ? "-shut" : ""}`);

interface FaceEyes {
  /** Middle of each eye, as a share of the picture. */
  centres: { x: number; y: number }[];
  /** Pupil width, as a share of the picture. */
  pupil: number;
  /** How far a pupil may travel, as a share of the picture. */
  reach: number;
  /** CSS background of a pupil, with its highlight. */
  fill: string;
}

const eyes = (left: [number, number], right: [number, number], pupil: number, reach: number, fill: string): FaceEyes => ({
  centres: [left, right].map(([x, y]) => ({ x, y })),
  pupil,
  reach,
  fill,
});
const glint = (colour: string) => `radial-gradient(circle at 33% 31%, ${colour} 14%, transparent 15.5%)`;

export const FACE_EYES: Record<Look, FaceEyes> = {
  fur: eyes([0.2842, 0.4601], [0.5897, 0.4602], 0.136, 0.031, `${glint("#fff")}, #0a0f18`),
  draw: eyes([0.2844, 0.2806], [0.5485, 0.2773], 0.124, 0.045, "#14151c"),
  sew: eyes(
    [0.2977, 0.2612],
    [0.5862, 0.2576],
    0.142,
    0.045,
    "linear-gradient(#b4e01c, #b4e01c) 50% / 9% 34% no-repeat, radial-gradient(circle, #15392d 56%, #07180f 60%, #1f4a3b 68%, #0c241b)",
  ),
  print: eyes([0.268, 0.2785], [0.5359, 0.2752], 0.134, 0.035, `${glint("#fbf4e4")}, #2a3fae`),
  build: eyes([0.2706, 0.2834], [0.5431, 0.28], 0.136, 0.045, `${glint("#f6e4cc")}, #35251e`),
  pour: eyes([0.3189, 0.3048], [0.5717, 0.3016], 0.118, 0.045, "radial-gradient(ellipse 8% 20% at 35% 34%, #ffd3ea 92%, transparent), radial-gradient(circle, #7c0f56 40%, #4d0838)"),
  machine: eyes([0.2604, 0.2895], [0.5364, 0.2861], 0.15, 0.035, "linear-gradient(#0000 34%, #3a3d42 38% 46%, #0000 50%), #050607"),
};
