import type { Shot, Storyboard } from "./types";

/** How long one shot takes to replace the last, in seconds. */
export const CHANGE = 0.42;

export const shotSeconds = (board: Storyboard, shot: Shot) => (shot.beats * 60) / board.bpm;

export const filmSeconds = (board: Storyboard) =>
  board.shots.reduce((total, shot) => total + shotSeconds(board, shot), 0);

export function locate(board: Storyboard, time: number) {
  let start = 0;
  for (let index = 0; index < board.shots.length; index++) {
    const length = shotSeconds(board, board.shots[index]);
    if (time < start + length || index === board.shots.length - 1) {
      return { index, start, length, local: Math.max(0, Math.min(time - start, length)) };
    }
    start += length;
  }
  return { index: -1, start: 0, length: 0, local: 0 };
}

/** A moment when every word of the shot is on screen. */
export function restTime(board: Storyboard, index: number): number {
  let start = 0;
  for (let i = 0; i < index; i++) start += shotSeconds(board, board.shots[i]);
  const shot = board.shots[index];
  return shot ? start + shotSeconds(board, shot) * 0.8 : 0;
}

export function clockText(seconds: number): string {
  // Rounded, so the counter and "11 seconds" in the text always agree.
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
