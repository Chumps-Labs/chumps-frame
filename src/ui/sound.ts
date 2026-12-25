import { usePreferences } from "./preferences";

let context: AudioContext | null = null;

/** One shared audio context, created on the first sound. */
export function audioContext(): AudioContext {
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  return context;
}

/** The soft pop when a style lands. Silent unless sound is on. */
export function playPop() {
  if (!usePreferences.getState().sound) return;
  const audio = audioContext();
  const now = audio.currentTime;
  const tone = audio.createOscillator();
  const level = audio.createGain();
  tone.frequency.setValueAtTime(460, now);
  tone.frequency.exponentialRampToValueAtTime(150, now + 0.09);
  level.gain.setValueAtTime(0.0001, now);
  level.gain.exponentialRampToValueAtTime(0.22, now + 0.008);
  level.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
  tone.connect(level).connect(audio.destination);
  tone.start(now);
  tone.stop(now + 0.15);
}
