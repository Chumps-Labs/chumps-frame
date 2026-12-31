import { usePreferences } from "./preferences";

let context: AudioContext | null = null;

/** One shared audio context, created on the first sound. */
export function audioContext(): AudioContext {
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  return context;
}

/** Tap feedback, modelled on the sounds of an editing desk. */
export type Tap =
  | "press" // a key going down
  | "release" // and coming back up
  | "tick" // a choice, a tab, one frame more or less
  | "snap" // a clip snapping to the timeline
  | "cut" // the razor
  | "shutter" // start a render
  | "scrub" // one notch of the playhead
  | "peel"
  | "stick"
  | "boing"
  | "ripple" // pixels spreading over the mascot
  | "done"; // the render is finished

/** What a phone's motor does for each, in ms. Browsers without one ignore it. */
const BUZZ: Partial<Record<Tap, number | number[]>> = {
  press: 8,
  tick: 5,
  snap: 14,
  cut: [6, 30, 12],
  shutter: [12, 45, 20],
  scrub: 3,
  peel: [4, 25, 4, 25, 8],
  stick: 20,
  boing: [10, 50, 6, 50, 4],
  ripple: [6, 40, 6, 40, 12],
  done: [10, 50, 10, 50, 24],
};

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseFor(audio: BaseAudioContext): AudioBuffer {
  let buffer = noises.get(audio);
  if (!buffer) {
    buffer = audio.createBuffer(1, Math.round(audio.sampleRate * 0.3), audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noises.set(audio, buffer);
  }
  return buffer;
}

/** Write one sound into any audio context. `pitch` 1 is normal. */
function scoreTap(audio: BaseAudioContext, out: AudioNode, kind: Tap, start: number, pitch = 1) {
  const shaped = (from: number, length: number, peak: number) => {
    const level = audio.createGain();
    level.gain.setValueAtTime(0.0001, from);
    level.gain.exponentialRampToValueAtTime(peak, from + 0.0015);
    level.gain.exponentialRampToValueAtTime(0.0001, from + length);
    level.connect(out);
    return level;
  };
  const tone = (type: OscillatorType, high: number, low: number, delay: number, length: number, peak: number) => {
    const at = start + delay;
    const source = audio.createOscillator();
    source.type = type;
    source.frequency.setValueAtTime(high * pitch, at);
    source.frequency.exponentialRampToValueAtTime(low * pitch, at + length);
    source.connect(shaped(at, length, peak));
    source.start(at);
    source.stop(at + length + 0.01);
  };
  const click = (frequency: number, sharp: number, delay: number, length: number, peak: number) => {
    const at = start + delay;
    const source = audio.createBufferSource();
    source.buffer = noiseFor(audio);
    const band = audio.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = frequency * pitch;
    band.Q.value = sharp;
    source.connect(band).connect(shaped(at, length, peak));
    source.start(at, Math.random() * 0.05, length + 0.01);
  };

  switch (kind) {
    case "press":
      click(3000, 0.9, 0, 0.014, 0.8);
      tone("sine", 220, 90, 0, 0.05, 0.55);
      break;
    case "release":
      click(4600, 1.2, 0, 0.009, 0.4);
      tone("sine", 340, 230, 0, 0.022, 0.16);
      break;
    case "tick":
      click(5200, 2.5, 0, 0.009, 0.75);
      tone("triangle", 2100, 1600, 0, 0.014, 0.16);
      break;
    case "snap":
      click(2500, 1, 0, 0.016, 0.8);
      tone("triangle", 640, 1280, 0, 0.034, 0.24);
      tone("sine", 190, 100, 0.004, 0.06, 0.5);
      break;
    case "cut":
      click(6500, 0.7, 0, 0.05, 0.4);
      click(2200, 1, 0.045, 0.016, 0.95);
      tone("sine", 260, 80, 0.045, 0.06, 0.45);
      break;
    case "shutter":
      click(1900, 0.8, 0, 0.022, 0.9);
      tone("sine", 160, 65, 0, 0.06, 0.55);
      click(2700, 0.8, 0.08, 0.02, 0.8);
      tone("sine", 210, 90, 0.08, 0.06, 0.4);
      tone("triangle", 440, 880, 0.13, 0.14, 0.12);
      break;
    case "scrub":
      click(6000, 3, 0, 0.006, 0.4);
      tone("triangle", 1500, 1300, 0, 0.009, 0.08);
      break;
    case "peel":
      // A run of tiny tears that gets quicker and higher.
      for (let i = 0; i < 12; i++) {
        const along = i / 11;
        click(1300 + along * 3200, 1.4, 0.26 * along ** 0.8, 0.02, 0.3 + along * 0.35);
      }
      break;
    case "stick":
      click(1300, 0.8, 0, 0.024, 0.8);
      tone("sine", 170, 55, 0, 0.1, 0.75);
      break;
    case "ripple":
      // Small square blips climbing outward.
      for (let i = 0; i < 9; i++) {
        tone("square", 420 * 1.13 ** i, 430 * 1.13 ** i, i * 0.045, 0.035, 0.1 * (1 - i / 12));
        click(2400 + i * 420, 2, i * 0.045, 0.012, 0.3);
      }
      tone("sine", 150, 60, 0, 0.14, 0.45);
      break;
    case "boing": {
      const source = audio.createOscillator();
      source.type = "triangle";
      const curve = Float32Array.from({ length: 90 }, (_, i) => {
        const t = i / 89;
        return (250 + 170 * t + 110 * Math.exp(-3 * t) * Math.sin(t * 44)) * pitch;
      });
      source.frequency.setValueCurveAtTime(curve, start, 0.55);
      source.connect(shaped(start, 0.6, 0.34));
      source.start(start);
      source.stop(start + 0.62);
      break;
    }
    case "done":
      [660, 880, 1320].forEach((note, i) => tone("triangle", note, note, i * 0.08, 0.24, 0.26));
      click(5200, 2.5, 0, 0.009, 0.5);
      break;
  }
}

let output: GainNode | null = null;

/** The shared context and volume, or nothing while sounds are off or the browser would hold them back. */
function speaker(): { audio: AudioContext; out: GainNode } | null {
  if (!usePreferences.getState().taps) return null;
  // Hover sounds can come before the first tap. Browsers would hold them back and play them all at once.
  if (!context && navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  const audio = audioContext();
  if (!output) {
    output = audio.createGain();
    output.gain.value = 0.42;
    output.connect(audio.destination);
  }
  return { audio, out: output };
}

/** Two seconds of soft noise whose end runs into its start, so it can go round without a seam. */
function softNoise(audio: BaseAudioContext): AudioBuffer {
  const { sampleRate } = audio;
  const length = sampleRate * 2;
  const seam = Math.round(sampleRate * 0.1);
  const raw = new Float32Array(length + seam);
  let slow = 0;
  for (let i = 0; i < raw.length; i++) {
    const white = Math.random() * 2 - 1;
    slow += (white - slow) * 0.12;
    raw[i] = slow * 1.7 + white * 0.16;
  }
  const buffer = audio.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const t = Math.min(1, i / seam);
    data[i] = raw[i] * Math.sin((t * Math.PI) / 2) + (i < seam ? raw[length + i] * Math.cos((t * Math.PI) / 2) : 0);
  }
  return buffer;
}

let broom: { source: AudioBufferSourceNode; tone: BiquadFilterNode; level: GainNode } | null = null;

/**
 * One long brush stroke. Call it every frame while something is swept, with how much from 0 to 1. It swells
 * and brightens with the sweep, bridges the small gaps in between, and fades out by itself afterwards.
 */
export function sweepSound(strength: number) {
  const to = speaker();
  if (!to) return;
  const { audio, out } = to;
  const now = audio.currentTime;
  if (!broom) {
    const source = audio.createBufferSource();
    source.buffer = softNoise(audio);
    source.loop = true;
    const floor = audio.createBiquadFilter();
    floor.type = "highpass";
    floor.frequency.value = 260;
    const tone = audio.createBiquadFilter();
    tone.type = "lowpass";
    tone.Q.value = 0.3;
    tone.frequency.value = 900;
    const level = audio.createGain();
    level.gain.value = 0;
    source.connect(floor).connect(tone).connect(level).connect(out);
    source.start();
    const mine = { source, tone, level };
    source.onended = () => {
      if (broom === mine) broom = null;
    };
    broom = mine;
  }
  const { source, tone, level } = broom;
  const amount = Math.min(1, Math.max(0, strength));
  const heard = level.gain.value;
  level.gain.cancelScheduledValues(now);
  level.gain.setValueAtTime(heard, now);
  level.gain.setTargetAtTime(0.35 + amount * 0.4, now, 0.09);
  level.gain.setTargetAtTime(0, now + 0.22, 0.13);
  tone.frequency.setTargetAtTime(1100 + amount * 1500, now, 0.16);
  source.stop(now + 1.6);
}

/** Play a tap, and buzz on phones that can. Silent when tap feedback is off. */
export function tap(kind: Tap, pitch = 1) {
  const to = speaker();
  if (!to) return;
  const { audio, out } = to;
  scoreTap(audio, out, kind, audio.currentTime + 0.002, pitch);
  const buzz = BUZZ[kind];
  // Browsers refuse, and complain, before the first real tap on the page.
  if (buzz && "vibrate" in navigator && navigator.userActivation?.hasBeenActive && window.matchMedia("(pointer: coarse)").matches) {
    navigator.vibrate(buzz);
  }
}
