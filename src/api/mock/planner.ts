import { HOUSE_STYLES, STYLES, styleName, type Format, type StyleId } from "@/presets/styles";
import { filmSeconds } from "@/film/timing";
import type { Shot, Storyboard } from "@/film/types";
import { newId, type SiteFacts } from "../types";
import { lookNotes, readLook } from "./look";
import { capital, clean, describe, findName, formatIn, line, listIn, propFor, secondsIn, sentences, spellDecades, subjectIn, subjectOf, tempoIn, withoutLinks } from "./words";

interface PlanInput {
  brief: string;
  style: StyleId;
  site?: SiteFacts;
  /** Pictures of the product, in order. */
  screens: string[];
  /** Notes on references: "what I like about it". */
  likes: string[];
  /** Colours read from reference pictures. */
  palette: string[];
}

export type Plan = { ask: string } | { board: Storyboard; name: string; reply: string; format?: Format };

const PROBLEM = /\?|tired|hate|sick of|stop\b|no more|instead of|used to|replaces?\b|still\b|manual|by hand|lost|forget|waste|problem|struggl|never again|too (?:many|much|long|slow)/i;
const ACTION = /available|out now|out today|try it|sign up|join|waitlist|download|get it|coming|launch(?:es|ing)? (?:on|today|tomorrow|next|this)|free\b|start (?:today|now|free)|pre-?order/i;
const DIRECTION = /^(?:use|keep|make it|make the|style|tone|format|no\b(?! more)|don['’]?t|avoid|please|music|sound|in the style|the (?:style|look|tone|mood)|it should (?:feel|look|be)|should (?:feel|look|be)|i want it|think\b|like a\b|something\b)/i;

/** "in the style of a neon arcade", "that looks like a newspaper", "in a pastel look" */
const STYLE_TAIL =
  /[,\s]*(?:\b(?:in|with)\s+(?:the\s+|an?\s+)?(?:style|look|feel|vibe|aesthetic)\s+(?:of|like)\b.*|\bin\s+an?\s+[\w\s,-]{2,40}?\s(?:style|look|feel|vibe|aesthetic)\b.*|\b(?:that\s+|which\s+)?(?:should\s+)?(?:looks?|feels?)\s+like\s+an?\b.*)$/i;

/** A few words that only describe a look, such as "Vintage seventies poster" or "Calm and minimal". */
const onlyStyle = (s: string) =>
  s.split(" ").length <= 7 &&
  readLook(s).found &&
  !/\b(?:is|are|helps?|lets?|makes?|has|have|for|that|which|you|your|we|our|my|it|its|to)\b/i.test(s);

const spell = (seconds: number) => `${Math.round(seconds)} seconds`;

const DURATION = /\b(?:in|for|about|around)?\s*\d{1,3}[ -]?(?:s|secs?|seconds?)\b(?:\s+long)?/gi;

export function planFilm(input: PlanInput): Plan {
  const { site } = input;
  const brief = spellDecades(withoutLinks(input.brief));
  const style = HOUSE_STYLES.find((s) => brief.includes(s.name))?.id ?? input.style;
  const quoted = [...brief.matchAll(/["“]([^"”]{3,80})["”]/g)].map((m) => clean(m[1]));
  const plain = brief.replace(/["“][^"”]*["”]/g, " ").replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, "• ");

  const bullets: string[] = [];
  const direction: string[] = [];
  const body: string[] = [];
  for (const sentence of sentences(plain)) {
    if (sentence.startsWith("• ")) {
      bullets.push(capital(clean(sentence.slice(2)).replace(/[.;,]$/, "")));
      continue;
    }
    if (DIRECTION.test(sentence) || onlyStyle(sentence)) {
      direction.push(sentence);
      continue;
    }
    let text = sentence;
    const tail = text.match(STYLE_TAIL)?.[0];
    if (tail) {
      direction.push(clean(tail.replace(/^[,\s]+/, "")));
      text = text.slice(0, text.length - tail.length);
    }
    const comma = text.lastIndexOf(",");
    if (comma > 0 && onlyStyle(clean(text.slice(comma + 1)))) {
      direction.push(clean(text.slice(comma + 1)));
      text = text.slice(0, comma);
    }
    text = subjectOf(clean(text.replace(DURATION, " "))).replace(/\s+,/g, ",");
    if (text.length > 2) body.push(text);
  }

  const name = site?.name || findName(plain);
  const nothingAdded = !site && !input.screens.length && !quoted.length && !bullets.length;
  const count = body.join(" ").split(/\s+/).filter(Boolean).length - (name ? name.split(" ").length : 0);
  const askAbout = `What should people know about ${name}? One sentence is enough.`;
  if (nothingAdded && name && count < 2) return { ask: askAbout };
  if (nothingAdded && !name && count < 4) {
    return { ask: "Tell me what the film is about. One sentence is enough: what it does, and who it is for." };
  }

  // Take each sentence for the one job it does best.
  const left = [...body];
  const take = (match: (s: string) => boolean) => {
    const at = left.findIndex(match);
    return at < 0 ? "" : left.splice(at, 1)[0];
  };
  let points = bullets.slice(0, 4);
  let head = "";

  let what = "";
  const named = name ? left.findIndex((s) => s.toLowerCase().includes(name.toLowerCase())) : -1;
  if (named >= 0) {
    const [sentence] = left.splice(named, 1);
    const at = sentence.toLowerCase().indexOf(name.toLowerCase());
    const before = clean(sentence.slice(0, at));
    const after = clean(sentence.slice(at + name.length).replace(/^\s*(?:[,:–—-]|is\b|,?\s*which\b)?\s*/i, "")).replace(/[.!]+$/, "");
    const list = points.length < 2 ? listIn(after) : null;
    if (list && !/\b(?:that|which)\b/i.test(after)) ({ head, items: points } = list);
    else if (after.split(" ").length >= 2) what = describe(after);
    else if (/^(?:an?|the|our|my)\s/i.test(before)) what = describe(clean(before.replace(/,?\s*(?:called|named)$/i, "")));
  }
  if (!what && site?.description) what = line(site.description, 10);

  const close = take((s) => ACTION.test(s) && s.split(" ").length <= 12);
  const hookSaid = quoted[0] ?? take((s) => PROBLEM.test(s));
  if (points.length < 2) {
    const at = left.findIndex((s) => listIn(s));
    const list = at >= 0 ? listIn(left.splice(at, 1)[0]) : null;
    if (list) ({ head, items: points } = list);
  }
  const headings = (site?.headings ?? []).filter((h) => h.toLowerCase() !== name.toLowerCase());
  const hook = hookSaid || (site ? (headings.shift() ?? "") : "");
  if (!what && left.length) what = describe(left.shift() ?? "");
  // A list whose first entry is the subject itself: "a design conference in Berlin, 12 talks, 3 workshops".
  if (!name && !what && !hook && !head && points.length > 2 && points[0].split(" ").length > 2) what = line(points.shift() ?? "");
  // Without a product name, what the list is about opens the film.
  if (!name && head && !what && !hook) {
    what = line(head);
    head = "";
  }
  const extra = [...quoted.slice(1), ...left, ...headings].filter((s) => s && line(s) !== what);
  if (nothingAdded && name && !what && !hook && !points.length && !extra.length) return { ask: askAbout };

  const shots: Omit<Shot, "id" | "beats">[] = [];
  let lastProp: Shot["prop"];
  const titled = (text: string) => {
    const prop = propFor(text, lastProp);
    lastProp = prop ?? lastProp;
    shots.push({ kind: "title", text, prop });
  };

  if (hook) titled(line(hook));
  if (name) shots.push({ kind: "title", text: /[.!?]$/.test(name) ? name : `Meet ${name}.` });
  if (what && what !== line(hook)) titled(what);

  const captions = [...extra];
  input.screens.slice(0, 6).forEach((id, i) => {
    const caption = captions.shift();
    shots.push({ kind: "screen", screen: id, text: caption ? line(caption, 7) : i === 0 && !what ? "Here it is." : "" });
  });
  if (points.length) {
    shots.push({ kind: "points", text: head ? line(head, 7).replace(/\.$/, "") : "", points: points.map((item) => line(item, 6).replace(/\.$/, "")) });
  }
  for (const more of captions.slice(0, points.length || input.screens.length ? 1 : 2)) titled(line(more));

  const closing = close ? line(close, 9) : (site?.host ?? "");
  if (name) {
    shots.push({ kind: "end", text: name, note: closing });
  } else {
    const last = closing || subjectIn(body[0] ?? "") || line(what || hook || body[0] || "Here it is", 7);
    // Never say the same thing twice in a short film.
    if (shots.length < 2 || !shots.some((shot) => shot.text === last)) shots.push({ kind: "end", text: last });
  }

  const words = [brief, ...input.likes].join(". ");
  const bpm = tempoIn(words);
  const target = secondsIn(input.brief) ?? Math.min(24, Math.max(6, shots.length * 2.6));

  const board: Storyboard = {
    name: name || capital(line(what || hook || "New film", 5).replace(/[.!?]$/, "")),
    link: site?.host,
    bpm,
    style,
    notes: "",
    shots: shots.map((shot) => ({ ...shot, id: newId(), beats: 4 })),
  };
  let styleLine = styleName(style);
  if (style === "custom") {
    const result = readLook([...direction, ...input.likes, brief].join(". "), input.palette, site?.colour);
    board.look = result.look;
    board.notes = lookNotes(result, [...input.likes, ...direction]);
    styleLine = `your own style: ${result.say}`;
  } else {
    const extraNotes = [...input.likes, ...direction].filter(Boolean).map((note) => `- You said: ${note}`);
    board.notes = [STYLES.find((s) => s.id === style)?.direction, ...extraNotes].filter(Boolean).join("\n");
  }
  fitLength(board, target);

  return {
    board,
    name: board.name,
    format: formatIn(brief, true) ?? undefined,
    reply: `Here is a storyboard${name ? ` for ${name}` : ""}: ${board.shots.length} shots, ${spell(filmSeconds(board))}, in ${styleLine}. Change any line, then render the film.`,
  };
}

/** How many words a shot asks people to read. */
export function wordsIn(shot: Shot): number {
  return [shot.text, shot.note ?? "", ...(shot.points ?? [])].join(" ").split(/\s+/).filter(Boolean).length;
}

/** The fewest beats that still leave time to read the shot. */
export function readingBeats(board: Storyboard, shot: Shot): number {
  return Math.max(2, Math.ceil(((0.7 + wordsIn(shot) * 0.24) * board.bpm) / 60));
}

/** Share a length between the shots by how much there is to take in. */
export function fitLength(board: Storyboard, seconds: number) {
  const weight = (shot: Shot) =>
    2.6 + wordsIn(shot) * 0.42 + (shot.kind === "screen" ? 2.4 : 0) + (shot.kind === "end" ? 1.6 : 0) + (shot.points?.length ?? 0) * 0.8;
  const total = board.shots.reduce((sum, shot) => sum + weight(shot), 0) || 1;
  const beats = (seconds * board.bpm) / 60;
  for (const shot of board.shots) {
    shot.beats = Math.min(24, Math.max(readingBeats(board, shot), Math.round((weight(shot) / total) * beats)));
  }
}
