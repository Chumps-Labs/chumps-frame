import { filmSeconds } from "@/film/timing";
import type { Storyboard } from "@/film/types";
import { readable } from "./look";
import { readingBeats, wordsIn } from "./planner";

export interface CheckResult {
  board: Storyboard;
  /** Plain notes on what was fixed or is worth a look. */
  notes: string[];
}

const joined = (numbers: number[]) =>
  numbers.length === 1 ? `Shot ${numbers[0]}` : `Shots ${numbers.slice(0, -1).join(", ")} and ${numbers[numbers.length - 1]}`;

/** Fixes what can be fixed safely and says so. */
export function checkFilm(input: Storyboard, pictureIds: Set<string>): CheckResult {
  const board: Storyboard = { ...input, shots: input.shots.map((shot) => ({ ...shot })) };
  const notes: string[] = [];

  board.shots = board.shots.filter((shot) => shot.kind !== "points" || (shot.points?.length ?? 0) > 0);
  for (const shot of board.shots) {
    if (shot.kind === "screen" && shot.screen && !pictureIds.has(shot.screen)) {
      shot.kind = "title";
      shot.screen = undefined;
    }
  }

  const quick: number[] = [];
  const wordy: number[] = [];
  board.shots.forEach((shot, i) => {
    const needed = readingBeats(board, shot);
    if (shot.beats < needed) {
      shot.beats = needed;
      quick.push(i + 1);
    }
    if (shot.kind !== "points" && wordsIn(shot) > 16) wordy.push(i + 1);
  });
  if (quick.length) notes.push(`${joined(quick)} went by too fast to read, so I gave ${quick.length > 1 ? "them" : "it"} more time.`);
  if (wordy.length) notes.push(`${joined(wordy)} ${wordy.length > 1 ? "have" : "has"} a lot of words. Shorter lines read better.`);
  if (board.look) board.look = readable(board.look);
  const seconds = filmSeconds(board);
  if (seconds > 60) notes.push(`The film runs ${Math.round(seconds)} seconds. Most launch films stay under 60.`);
  return { board, notes };
}
