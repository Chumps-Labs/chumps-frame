import type { Clip } from "@/ui/VideoPlayer";

/** The whole intro of Chumps Motion. */
export const INTRO: Clip = {
  name: "intro",
  seconds: 86,
  about: "The Chumps Motion intro: one character is drawn, sewn, printed, built, poured and machined, then lifts off.",
};

export interface WorkClip extends Clip {
  use: string;
  /** What someone could make with this kind of film. */
  makes: string;
}

/** Complete scenes from the intro. The launch comes first, then the order of the film. */
export const WORK: WorkClip[] = [
  { name: "launch", seconds: 20, use: "Launch", makes: "Lift off, then your name", about: "A rocket with eyes flies through six styles and ends on the Chumps Motion name." },
  { name: "explainer", seconds: 11.9, use: "Explainer", makes: "Your idea, drawn step by step", about: "A stick figure draws eyes and a chart on an empty box." },
  { name: "social", seconds: 8.1, use: "Social post", makes: "Loud, clear without sound", about: "The character printed in pink, yellow and blue ink." },
  { name: "feature", seconds: 8.9, use: "Feature", makes: "One feature, piece by piece", about: "The character built from card on a night stage, its chart lighting up." },
  { name: "preview", seconds: 9.7, use: "App preview", makes: "Close-ups, then the full view", about: "A dark metal version of the character, with keys lighting up in close-up." },
  { name: "loop", seconds: 5.97, use: "Hero loop", makes: "Loops with no visible cut", about: "Six styles side by side, each showing a slice of the same character." },
];

/** The film in the walk-through, scene by scene. */
export const CHARACTER: Clip = {
  name: "character",
  seconds: 78,
  about: "A launch film for a productivity app: a small black character slacks when you slack and grows when you work.",
};

export interface Shot {
  at: number;
  text: string;
  note: string;
}

export const SHOTS: Shot[] = [
  { at: 0, text: "Weren’t you going to study?", note: "It peeks in, half asleep" },
  { at: 5.4, text: "You slack. It slacks.", note: "Endless scrolling, both melt" },
  { at: 12.9, text: "What are you here to do?", note: "One task goes in, it wakes up" },
  { at: 15.9, text: "You lock in. It locks in.", note: "The headband goes on" },
  { at: 19.8, text: "It notices.", note: "A duck video, and one hard stare" },
  { at: 30, text: "It grows when you do.", note: "Finished work feeds it, level by level" },
  { at: 38, text: "Yours can be anything.", note: "The whole cast walks in" },
  { at: 45, text: "Then meet your friend’s.", note: "Two screens, one race" },
  { at: 54.8, text: "Whoever worked more wins.", note: "Victory lap" },
  { at: 59, text: "It doesn’t have a name yet.", note: "Not Fluffy. Not Destroyer." },
  { at: 69.2, text: "We’re building it now.", note: "Wave goodbye, eyes stay on" },
];
export const shotStill = (index: number) => `/video/still/shot-${index + 1}.webp`;
export const shotSeconds = (index: number) => (SHOTS[index + 1]?.at ?? CHARACTER.seconds) - SHOTS[index].at;
