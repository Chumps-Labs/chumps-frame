import { houseStyleFor, type HouseStyleId, type StyleId } from "@/presets/styles";
import { shotSeconds, filmSeconds } from "./timing";
import type { Storyboard } from "./types";

/** The score and the effects are written from the storyboard: one bar per four beats, one hit per change of shot. */

const RATE = 44100;
const CHORDS = [
  [0, 4, 7],
  [9, 12, 16],
  [5, 9, 12],
  [7, 11, 14],
];

type Hit = "scratch" | "tick" | "thunk" | "wood" | "drip" | "servo";

interface Band {
  root: number;
  lead: OscillatorType;
  bass: OscillatorType;
  ring: number; // how long a plucked note rings, in seconds
  kick: number;
  hat: number;
  everyBeat: boolean;
  hit: Hit;
}

const BANDS: Record<HouseStyleId, Band> = {
  draw: { root: 196, lead: "triangle", bass: "triangle", ring: 0.24, kick: 0.35, hat: 0.1, everyBeat: false, hit: "scratch" },
  sew: { root: 174.6, lead: "sine", bass: "sine", ring: 0.42, kick: 0.32, hat: 0.05, everyBeat: false, hit: "tick" },
  print: { root: 146.8, lead: "square", bass: "sawtooth", ring: 0.13, kick: 0.85, hat: 0.18, everyBeat: true, hit: "thunk" },
  build: { root: 164.8, lead: "triangle", bass: "triangle", ring: 0.32, kick: 0.4, hat: 0.08, everyBeat: false, hit: "wood" },
  pour: { root: 155.6, lead: "sine", bass: "square", ring: 0.22, kick: 0.6, hat: 0.08, everyBeat: true, hit: "drip" },
  machine: { root: 110, lead: "sawtooth", bass: "sawtooth", ring: 0.1, kick: 0.95, hat: 0.2, everyBeat: true, hit: "servo" },
};

function bandFor(board: Storyboard, style: StyleId): Band {
  if (style !== "custom") return BANDS[houseStyleFor(style)];
  const movement = board.look?.movement ?? "snappy";
  return movement === "soft" ? BANDS.sew : movement === "stepped" ? BANDS.build : { ...BANDS.print, lead: "triangle", kick: 0.65 };
}

export async function renderSound(board: Storyboard): Promise<AudioBuffer> {
  const total = filmSeconds(board);
  const audio = new OfflineAudioContext(2, Math.max(1, Math.ceil(total * RATE)), RATE);
  const beat = 60 / board.bpm;

  const master = audio.createGain();
  const glue = audio.createDynamicsCompressor();
  master.connect(glue).connect(audio.destination);
  master.gain.setValueAtTime(0.72, 0);
  master.gain.setValueAtTime(0.72, Math.max(0, total - 0.7));
  master.gain.linearRampToValueAtTime(0.0001, total);

  const hiss = audio.createBuffer(1, RATE, RATE);
  const samples = hiss.getChannelData(0);
  let n = 1;
  for (let i = 0; i < samples.length; i++) {
    n = (n * 16807) % 2147483647;
    samples[i] = (n / 2147483647) * 2 - 1;
  }

  const envelope = (at: number, peak: number, attack: number, release: number) => {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
    gain.connect(master);
    return gain;
  };
  const tone = (type: OscillatorType, from: number, to: number, at: number, peak: number, release: number, bright = 9000, attack = 0.004) => {
    if (at < 0 || at >= total) return;
    const osc = audio.createOscillator();
    const filter = audio.createBiquadFilter();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + release * 0.6);
    filter.type = "lowpass";
    filter.frequency.value = bright;
    osc.connect(filter).connect(envelope(at, peak, attack, release));
    osc.start(at);
    osc.stop(at + attack + release + 0.02);
  };
  const rustle = (at: number, peak: number, release: number, centre: number, q = 1, type: BiquadFilterType = "bandpass") => {
    if (at < 0 || at >= total) return;
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    source.buffer = hiss;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = centre;
    filter.Q.value = q;
    source.connect(filter).connect(envelope(at, peak, 0.004, release));
    source.start(at, (at * 7.3) % 0.9);
    source.stop(at + release + 0.03);
  };
  const kick = (at: number, level: number) => tone("sine", 140, 46, at, level, 0.2);

  const hits: Record<Hit, (at: number) => void> = {
    scratch: (at) => [0, 0.07, 0.13, 0.21].forEach((d, i) => rustle(at + d, 0.3 - i * 0.05, 0.06, 3200 + i * 700, 2.5)),
    tick: (at) => [0, 0.06, 0.12, 0.18, 0.24].forEach((d) => rustle(at + d, 0.2, 0.018, 5200, 5)),
    thunk: (at) => {
      tone("sine", 190, 52, at, 0.9, 0.17);
      rustle(at, 0.45, 0.07, 900);
    },
    wood: (at) => {
      tone("triangle", 820, 610, at, 0.42, 0.07);
      tone("triangle", 540, 420, at + 0.09, 0.34, 0.08);
      rustle(at, 0.16, 0.26, 4200);
    },
    drip: (at) => {
      tone("sine", 320, 980, at, 0.42, 0.11);
      tone("sine", 240, 760, at + 0.13, 0.3, 0.13);
    },
    servo: (at) => {
      rustle(at, 0.4, 0.022, 2600, 6);
      tone("sawtooth", 95, 280, at + 0.02, 0.17, 0.14, 1500);
      rustle(at + 0.17, 0.42, 0.02, 3300, 6);
    },
  };

  let start = 0;
  let count = 0;
  board.shots.forEach((shot, index) => {
    const band = bandFor(board, shot.style ?? board.style);
    const pitch = (semitone: number) => band.root * 2 ** (semitone / 12);
    const last = index === board.shots.length - 1 && board.shots.length > 1;
    const quiet = index === 0 && board.shots.length > 2;

    if (index > 0) hits[band.hit](start);
    if (last) {
      // The end card gets one long chord instead of a loop.
      kick(start, band.kick);
      [0, 4, 7, 12].forEach((step, i) => {
        tone(band.lead, pitch(step), pitch(step), start + i * 0.03, 0.16, Math.min(3, shotSeconds(board, shot)), 2600, 0.02);
      });
      tone("sine", pitch(-12), pitch(-12), start, 0.4, 1.8, 900, 0.01);
    } else {
      for (let b = 0; b < shot.beats; b++) {
        const at = start + b * beat;
        const chord = CHORDS[Math.floor(count / 4) % 4];
        if (!quiet && (band.everyBeat || count % 2 === 0)) kick(at, band.kick);
        if (!quiet) rustle(at + beat / 2, band.hat, 0.035, 8200, 1, "highpass");
        if (!quiet && !band.everyBeat && count % 4 === 3) rustle(at + beat * 0.75, band.hat * 0.8, 0.03, 8200, 1, "highpass");
        tone(band.bass, pitch(chord[0] - 12), pitch(chord[0] - 12), at, band.bass === "sine" ? 0.36 : 0.2, beat * 0.72, 420, 0.008);
        [0, 2].forEach((eighth, i) => {
          const note = chord[(count + eighth) % 3] + 12 * (i % 2);
          const level = band.lead === "square" || band.lead === "sawtooth" ? 0.075 : 0.17;
          tone(band.lead, pitch(note), pitch(note), at + (i * beat) / 2, level, band.ring, 3400);
        });
        count++;
      }
    }
    start += shotSeconds(board, shot);
  });

  return audio.startRendering();
}
