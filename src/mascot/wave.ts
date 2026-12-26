import type { HouseStyleId } from "@/presets/styles";

/** One square of the ripple, in CSS px. */
export const CELL = 11;
/** Width of the wave front, in squares. */
export const BAND = 5;
const SPEED = 0.85; // px per ms

/** One change of style, shared by everything it passes over. Places are in page px of the window. */
export interface Wave {
  id: HouseStyleId;
  x: number;
  y: number;
  /** Distance to the farthest corner it has to reach. */
  far: number;
  /** When it started, on the performance clock. */
  from: number;
}

/** How far the front has come, in px. It passes `far` with its whole band. */
export const reachOf = (wave: Wave, now: number) => Math.max(0, now - wave.from) * SPEED;
export const isOver = (wave: Wave, now: number) => reachOf(wave, now) > wave.far + BAND * CELL;

/** One strip per row of squares describes a stepped circle. */
export function discStrips(x: number, y: number, radius: number, cell: number, height: number): [left: number, top: number, width: number][] {
  const strips: [number, number, number][] = [];
  for (let top = 0; top < height; top += cell) {
    const dy = top + cell / 2 - y;
    if (Math.abs(dy) >= radius) continue;
    const half = Math.sqrt(radius * radius - dy * dy);
    const left = Math.floor((x - half) / cell) * cell;
    strips.push([left, top, Math.ceil((x + half) / cell) * cell - left]);
  }
  return strips;
}
