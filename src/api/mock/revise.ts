import { HOUSE_STYLES, STYLE_BY_ID, type Format } from "@/presets/styles";
import { filmSeconds } from "@/film/timing";
import type { Shot, Storyboard } from "@/film/types";
import { newId } from "../types";
import { coloursIn, lookNotes, readLook } from "./look";
import { fitLength } from "./planner";
import { capital, clean, formatIn, line, propFor, secondsIn } from "./words";

export interface Revision {
  board: Storyboard;
  format?: Format;
  reply: string;
}

const ORDER = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const WHICH = "(?:shot|scene|line)\\s+(?:number\\s+)?(\\d{1,2})|the\\s+(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|opening|final|end(?:ing)?)(?:\\s+(?:shot|scene|line|card))?";

function indexOf(board: Storyboard, digits?: string, word?: string): number {
  const count = board.shots.length;
  if (digits) return Number(digits) >= 1 && Number(digits) <= count ? Number(digits) - 1 : -1;
  if (!word) return -1;
  const w = word.toLowerCase();
  if (w === "last" || w === "final" || w.startsWith("end")) return count - 1;
  if (w === "opening") return 0;
  const at = ORDER.indexOf(w);
  return at < count ? at : -1;
}

const unquote = (text: string) => clean(text).replace(/^["“'‘]+|["”'’]+$/g, "");

/**
 * Changes made by typing. The demo understands a fixed set of plain requests.
 * Returns null when it did not understand, so the reply can say what it can do.
 */
export function reviseFilm(input: Storyboard, request: string): Revision | null {
  const board: Storyboard = { ...input, shots: input.shots.map((shot) => ({ ...shot, points: shot.points && [...shot.points] })) };
  const done: string[] = [];
  let format: Format | undefined;

  // Words in quotes stay whole, so "faster and calmer" as a line is not an instruction.
  const parts = request
    .split(/\n+|(?<=[.!?])\s+(?=[A-Z])|\s*;\s*|,?\s+(?:and then|then|and also|also)\s+|,?\s+and\s+(?=(?:use|make|add|remove|delete|drop|change|replace|call|end|swap|move|shot|set|go)\b)/i)
    .map(clean)
    .filter(Boolean);

  for (const part of parts) {
    const plain = part.replace(/["“][^"”]*["”]/g, " ").toLowerCase();

    const house = HOUSE_STYLES.find((s) => plain.includes(s.name.toLowerCase()));
    if (house && !/\b(?:say|says|line)\b/.test(plain)) {
      board.style = house.id;
      board.notes = STYLE_BY_ID[house.id].direction;
      board.accent = undefined;
      done.push(`It is now in ${house.name}`);
      continue;
    }

    const removal = part.match(new RegExp(`(?:remove|delete|drop|cut|lose|take out|get rid of)\\s+(?:${WHICH})`, "i"));
    if (removal) {
      const at = indexOf(board, removal[1], removal[2]);
      if (at < 0) return { board: input, reply: `There are only ${input.shots.length} shots, so I left it as it was.` };
      if (board.shots.length < 2) return { board: input, reply: "That is the only shot left, so I kept it." };
      board.shots.splice(at, 1);
      done.push(`Shot ${at + 1} is gone`);
      continue;
    }

    const swap = part.match(/swap\s+(?:shots?\s+)?(\d{1,2})\s+(?:and|with)\s+(?:shot\s+)?(\d{1,2})/i);
    if (swap) {
      const [a, b] = [indexOf(board, swap[1]), indexOf(board, swap[2])];
      if (a >= 0 && b >= 0) {
        [board.shots[a], board.shots[b]] = [board.shots[b], board.shots[a]];
        done.push(`Shots ${a + 1} and ${b + 1} have swapped places`);
        continue;
      }
    }

    const move = part.match(new RegExp(`move\\s+(?:${WHICH})\\s+(?:to\\s+)?(?:the\\s+)?(start|beginning|front|end|after\\s+(?:shot\\s+)?(\\d{1,2})|before\\s+(?:shot\\s+)?(\\d{1,2}))`, "i"));
    if (move) {
      const from = indexOf(board, move[1], move[2]);
      if (from >= 0) {
        const [shot] = board.shots.splice(from, 1);
        const where = move[3].toLowerCase();
        const to = where.startsWith("after") ? Number(move[4]) - (from < Number(move[4]) ? 1 : 0)
          : where.startsWith("before") ? Number(move[5]) - 1 - (from < Number(move[5]) - 1 ? 1 : 0)
          : where === "end" ? board.shots.length : 0;
        board.shots.splice(Math.max(0, Math.min(board.shots.length, to)), 0, shot);
        done.push("I moved that shot");
        continue;
      }
    }

    const add = part.match(/^(?:please\s+)?add\s+(?:an?\s+|another\s+|one more\s+)?(?:new\s+)?(?:shot|line|scene|title)?\s*(?:about|saying|that says|which says|with|for|on|:)?\s*(.+?)(?:\s+(after|before)\s+(?:shot\s+)?(\d{1,2})|\s+at the (start|end|beginning))?[.!]?$/i);
    if (add && unquote(add[1]).length > 1) {
      const text = line(unquote(add[1]), 10);
      const shot: Shot = { id: newId(), kind: "title", text, prop: propFor(text), beats: 5 };
      const ends = board.shots.at(-1)?.kind === "end";
      const at = add[2]
        ? Number(add[3]) - (add[2].toLowerCase() === "before" ? 1 : 0)
        : add[4] && add[4].toLowerCase() !== "end" ? 0 : board.shots.length - (ends ? 1 : 0);
      const place = Math.max(0, Math.min(board.shots.length, at));
      board.shots.splice(place, 0, shot);
      done.push(`Shot ${place + 1} is new: ${text}`);
      continue;
    }

    const longer = part.match(new RegExp(`(?:make\\s+|hold\\s+|keep\\s+)?(?:${WHICH})\\s+(?:(?:a\\s+(?:bit|little)|much|for|on screen)\\s+)*(shorter|longer|faster|slower|quicker)`, "i"));
    if (longer) {
      const at = indexOf(board, longer[1], longer[2]);
      if (at >= 0) {
        const up = /longer|slower/i.test(longer[3]);
        board.shots[at].beats = Math.max(2, Math.min(24, Math.round(board.shots[at].beats * (up ? 1.5 : 0.65))));
        done.push(`Shot ${at + 1} is ${up ? "longer" : "shorter"}`);
        continue;
      }
    }

    const rewrite =
      part.match(new RegExp(`(?:${WHICH})\\s*(?:should\\s+(?:say|be|read)|to\\s+(?:say|read)|says?|reads?|to|:|=|into)\\s+(.+)$`, "i")) ??
      part.match(/(?:the\s+)?(title|headline|hook|opening line)()\s+(?:should\s+(?:say|be|read)|to(?:\s+say)?|says?|:)\s+(.+)$/i);
    if (rewrite) {
      const heading = /title|headline|hook|opening line/i.test(rewrite[1] ?? "");
      const at = heading ? 0 : indexOf(board, rewrite[1], rewrite[2]);
      if (at >= 0) {
        const text = capital(unquote(rewrite[3]));
        const shot = board.shots[at];
        if (shot.kind === "points") board.shots[at] = { ...shot, kind: "title", points: undefined, text };
        else shot.text = text;
        done.push(`Shot ${at + 1} now says: ${text}`);
        continue;
      }
      return { board: input, reply: `There are only ${input.shots.length} shots, so I left it as it was.` };
    }

    const replace = part.match(/(?:replace|change|swap)\s+["“]?(.+?)["”]?\s+(?:with|to|for)\s+["“]?(.+?)["”]?[.!]?$/i);
    if (replace) {
      const [, from, to] = replace;
      let hits = 0;
      const exchange = (text: string) => {
        const at = text.toLowerCase().indexOf(from.toLowerCase());
        if (at < 0) return text;
        hits++;
        return text.slice(0, at) + to + text.slice(at + from.length);
      };
      for (const shot of board.shots) {
        shot.text = exchange(shot.text);
        if (shot.note) shot.note = exchange(shot.note);
        if (shot.points) shot.points = shot.points.map(exchange);
      }
      if (hits) {
        done.push(`I changed “${from}” to “${to}” in ${hits === 1 ? "one place" : `${hits} places`}`);
        continue;
      }
    }

    const rename = part.match(/(?:call it|rename (?:it|the film|the product)?\s*(?:to)?|the name is|it['’]?s called|name it)\s+(.+)$/i);
    if (rename) {
      const name = unquote(rename[1]).replace(/[.!]$/, "");
      const old = board.name;
      for (const shot of board.shots) shot.text = shot.text.split(old).join(name);
      board.name = name;
      done.push(`The product is now called ${name}`);
      continue;
    }

    const close = part.match(/(?:end|finish|close)\s+(?:it\s+)?(?:with|on)\s+(.+)$/i);
    if (close) {
      const last = board.shots[board.shots.length - 1];
      const text = line(unquote(close[1]), 9);
      if (last.kind === "end" && last.note !== undefined) last.note = text;
      else last.text = text;
      done.push(`It now ends with: ${text}`);
      continue;
    }

    const look = part.match(/(?:in the style of|make it (?:look|feel) (?:more\s+)?(?:like\s+)?|(?:my own )?(?:style|look)\s*(?:should be|is|:|to)\s*|i want it (?:to (?:look|feel))?\s*)(.+)$/i);
    const mood = readLook(part);
    const colours = coloursIn(plain);
    if (look || (mood.found && !colours.length && !secondsIn(part))) {
      const result = readLook(look?.[1] ?? part);
      if (result.found) {
        board.style = "custom";
        board.look = result.look;
        board.accent = undefined;
        board.notes = lookNotes(result, [part]);
        done.push(`The look is now ${result.say}`);
        continue;
      }
    }
    if (colours.length) {
      board.accent = colours[0];
      done.push(`I changed the main colour to ${colours[0]}`);
      continue;
    }

    const asked = formatIn(plain);
    if (asked) {
      format = asked;
      done.push(format === "both" ? "You get both formats" : `The format is now ${format}`);
      continue;
    }

    const seconds = secondsIn(part);
    if (seconds || /\bshorter\b|\blonger\b|too long|too short|trim/.test(plain)) {
      const now = filmSeconds(board);
      const target = seconds ?? now * (/longer|too short/.test(plain) ? 1.3 : 0.72);
      fitLength(board, target);
      done.push(`It runs ${Math.round(filmSeconds(board))} seconds now`);
      continue;
    }
    if (/faster|quicker|more energy|energetic|punchier|speed (?:it )?up|livelier/.test(plain)) {
      board.bpm = Math.min(160, Math.round(board.bpm * 1.18));
      done.push("It moves faster now");
      continue;
    }
    if (/slower|calmer|slow (?:it )?down|gentler|more relaxed/.test(plain)) {
      board.bpm = Math.max(66, Math.round(board.bpm * 0.84));
      done.push("It moves slower now");
      continue;
    }
  }

  if (!done.length) return null;
  return { board, format, reply: `${done.join(". ").replace(/([.!?])\. /g, "$1 ")}`.replace(/([^.!?])$/, "$1.") };
}

export const CAN_DO =
  "I did not follow that. In demo mode I can change words, order, length, speed, colour, style and format. For example: “Shot 2 should say Count every box”, “Make it 10 seconds”, or “Use Print it”.";
