import type { PropId } from "@/film/types";

/** Small, predictable text tools for the demo planner. No model is involved. */

export const clean = (text: string) => text.replace(/\s+/g, " ").trim();

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const WEAK = new Set(
  "the a an of to and or with for in on at by from that which so but your our my is are as it its their into without when who".split(" "),
);
const BREAKS = new Set("and so but because which that while without when".split(" "));
const bare = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}'’]/gu, "");

/** Cut a long line at a natural break. */
function shorten(text: string, limit = 9): string {
  const words = clean(text).split(" ");
  if (words.length <= limit) return words.join(" ");
  for (let i = Math.min(limit, words.length - 1); i >= 4; i--) {
    if (/[,;:]$/.test(words[i - 1]) || BREAKS.has(bare(words[i]))) {
      return words.slice(0, i).join(" ").replace(/[,;:]$/, "");
    }
  }
  const cut = words.slice(0, limit);
  while (cut.length > 3 && WEAK.has(bare(cut[cut.length - 1]))) cut.pop();
  return cut.join(" ");
}

export function line(text: string, limit = 9): string {
  const short = capital(shorten(text, limit)).replace(/[\s,;:–—-]+$/, "");
  return /[.!?…]$/.test(short) || short.split(" ").length < 3 ? short : `${short}.`;
}

const LINKS = /\b(?:https?:\/\/|www\.)\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|io|app|dev|co|net|org|ai|so|me|xyz|example)(?:\/\S*)?/gi;

export const findLinks = (text: string): string[] => (text.match(LINKS) ?? []).map((l) => l.replace(/[),.;!?]+$/, ""));

/** Line breaks survive, because lists are written with them. "Get it at relay.com" keeps its link. */
export const withoutLinks = (text: string) =>
  text
    .replace(LINKS, (link: string, at: number, whole: string) => (/\b(?:at|on|via|from)\s$/i.test(whole.slice(Math.max(0, at - 6), at)) ? link : " "))
    .replace(/[^\S\n]+/g, " ")
    .trim();

export function sentences(text: string): string[] {
  return text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => clean(s))
    .filter(Boolean);
}

const NOT_NAMES = new Set(
  `i we it this that the a an our my your they he she you make create launch film video please show add use start end open close
   with for and but so if when in on at to monday tuesday wednesday thursday friday saturday sunday today tomorrow january february
   march april may june july august september october november december no yes hi hello hey can could should would its it's what who how why
   new app ios android mac windows web ai api draw sew print build pour machine now just there here every each all some meet introducing
   act acting imagine design write generate produce objective role goal task context style premium product motion graphics`
    .split(/\s+/)
    .filter(Boolean),
);

// A full stop belongs to a name only when something follows it directly, as in "3.0".
const WORD = "[A-Z0-9](?:[\\w&'’+-]|\\.(?=\\w))*";
const NAME = `(?<name>${WORD}(?:\\s+${WORD}){0,2})`;
const NAME_AFTER = [
  `(?:[Mm]eet|[Ii]ntroducing|[Aa]nnounc(?:e|ing)|[Ll]aunch(?:ing)?|[Ff]or|[Aa]bout|[Oo]f)\\s+(?:(?:our|my|the|a|an)\\s+)?(?:new\\s+)?(?:(?:app|product|tool|startup|site|game)\\s+)?["“]?${NAME}`,
  `(?:^|[.!?]\\s+|\\n)["“]?${NAME}["”]?\\s+(?:is|helps|lets|makes|turns|gives|keeps|shows|finds|sends|tracks|builds|counts|does|has|now|can|will|replaces|connects|plans|reads|writes|runs)\\b`,
  `(?:^|[.!?]\\s+|\\n)["“]?${NAME}["”]?\\s*[,:–—-]\\s+(?:an?|the|your|our)\\s`,
  `(?:app|product|tool|startup|site|game|brand|company|platform|service)\\s+${NAME}`,
  // Any other capitalised word in mid sentence, unless it is a place: "in Berlin", "from Leeds".
  `(?:^|\\s)(?!(?:in|at|from|near|to|on|by|until|since)\\s)[a-z'’]+,?\\s+["“]?${NAME}`,
].map((pattern) => new RegExp(pattern));

/** "Product name - Nimbus", as people fill in a form. A blank still in its brackets is not a name. */
const NAMED = /(?:^|\n)[\s*•-]*(?:(?:product|brand|app|company|project)(?:['’]s)?\s+)?name\s*(?:[:=–—-]|is)\s*["“]?([^\n\[\]"”,;]{2,40}?)["”]?\s*(?=$|\n|[,;]|\.\s)/gi;

const CALLED = /\b(?:called|named)\s+(["“]?)((?:[^\s.,;:!?"“”()]|\.(?=\w))+(?:[^\S\n]+(?:[^\s.,;:!?"“”()]|\.(?=\w))+)*)/gi;
/** The words that end a name typed without capitals: "called fire drop and make it loud". */
const NAME_ENDS = new Set(
  `and or but so that which who whose with without for to in on at from by of as is are was it its it's this the a an my our your
   helps lets makes turns gives keeps shows finds sends tracks builds counts does has can will replaces connects plans reads writes runs
   make please pls show use add keep launch launching film video ad about where when while like because just short quick`
    .split(/\s+/)
    .filter(Boolean),
);
const isBig = (word = "") => /^[A-Z0-9]/.test(word);

/** What follows "called" or "named", up to where the sentence goes on: at most three words, or all of it in quotes. */
function calledIn(text: string): string {
  const found = [...text.matchAll(CALLED)].at(-1);
  if (!found) return "";
  const words = found[2].split(/\s+/);
  if (found[1]) return words.join(" ");
  const name: string[] = [];
  for (const [i, word] of words.entries()) {
    const joins = isBig(words[0]) && /^(?:and|of|the|&)$/i.test(word) && isBig(words[i + 1]);
    const length = /^\d+$/.test(word) && /^(?:s|secs?|seconds?|mins?|minutes?)$/i.test(words[i + 1] ?? "");
    if (i && !joins && (NAME_ENDS.has(word.toLowerCase()) || length || /^\d+(?:s|sec|min)$/i.test(word) || name.length >= 3)) break;
    name.push(word);
  }
  return name.join(" ");
}

export function findName(text: string): string {
  // The last one said counts: it answers the question.
  const said = [...text.matchAll(NAMED)].at(-1)?.[1]?.trim();
  if (said) return said;
  const called = calledIn(text);
  if (called && !NOT_NAMES.has(called.toLowerCase())) return called;
  for (const pattern of NAME_AFTER) {
    const found = text.match(pattern)?.groups?.name?.replace(/[.,;:'’"”]+$/, "") ?? "";
    const words = found.split(/\s+/);
    while (words.length && NOT_NAMES.has(words[0].toLowerCase())) words.shift();
    const name = words.join(" ");
    if (name && !/^[\d.]+$/.test(name) && !NOT_NAMES.has(name.toLowerCase())) return name;
  }
  return "";
}

const POLITE = [
  /^(?:hi|hey|hello)\b[,!.\s]*/i,
  /^(?:please\s+)?(?:can|could|would) you\s+(?:please\s+)?/i,
  /^(?:please\s+)?(?:make|create|build|produce|generate|give|design|cut|do)\s+(?:me\s+|us\s+)?(?=(?:an?|the|our|my|some)?\s*(?:[\w-]+\s+){0,4}?(?:film|video|teaser|trailer|promo|ad|clip|animation|spot|reel|loop|preview)\b)/i,
  /^(?:please\s+)?(?:announce|announcing|say|explain|(?:tell|show) (?:people|everyone|them))\s+(?:that\s+)?/i,
  /^(?:i|we)(?:['’]d| would| am| are|['’]m|['’]re|['’]ve| have)?\s+(?:just\s+)?(?:want|need|like|making|launching|launched|building|built|made)\s+(?:to\s+(?:make|launch|announce|show|create|build)\s+)?/i,
  /^(?:an?|the|our|my|some)?\s*(?:[\w-]+\s+){0,4}?(?:film|video|teaser|trailer|promo|ad|clip|animation|spot|reel|loop|preview)\s+(?:for|about|of|on|that shows|showing|announcing|introducing|to (?:launch|announce|show|introduce))\s+/i,
];

/** Remove "make me a film about" and leave the subject. */
export function subjectOf(sentence: string): string {
  let rest = sentence;
  for (const pattern of POLITE) rest = rest.replace(pattern, "");
  return clean(rest);
}

/** "an app that counts boxes" becomes "It counts boxes." */
export function describe(what: string): string {
  const doing = what.match(/^(?:(?:an?|the|our|my)\s+[^,.]{2,44}?\s+)?(?:that|which)\s+(.+)$/i);
  if (doing) return line(`It ${doing[1]}`, 10);
  if (/^(?:helps|lets|makes|turns|gives|keeps|shows|finds|sends|tracks|builds|counts|replaces|connects|plans|reads|writes|runs|does)\b/i.test(what)) {
    return line(`It ${what.charAt(0).toLowerCase()}${what.slice(1)}`, 10);
  }
  return line(what, 10);
}

function partsOf(tail: string, enough: number): string[] {
  const parts = tail
    .replace(/[.!?]+$/, "")
    .split(/\s*,\s*(?:and\s+|or\s+)?|\s+and\s+|\s*;\s*|\s+\+\s+/)
    .map((part) => clean(part.replace(/^(?:it|they|you can|you)\s+(?:also\s+)?/i, "").replace(/^(?:an?|the|also|then|its|your)\s+/i, "")))
    .filter(Boolean);
  if (parts.length < enough || parts.length > 6 || parts.some((part) => part.split(" ").length > 6)) return [];
  return parts.slice(0, 4).map((part) => capital(part));
}

interface Listed {
  /** What the list is about, when the sentence says so before a colon or a dash. */
  head: string;
  items: string[];
}

export function listIn(sentence: string): Listed | null {
  const lead = sentence.match(/^(.{2,48}?)(?::|\s[-–—])\s+(.+)$/);
  const named = lead ? partsOf(lead[2], 2) : [];
  if (lead && named.length) return { head: capital(clean(lead[1])), items: named };
  const whole = partsOf(sentence, 3);
  if (whole.length) return { head: "", items: whole };
  const verb = sentence.match(
    /^(.*?)\b(?:features?|includes?|including|offers?|supports?|comes with|has|have|with|gives you|you get|you can|can|shows?|showing|like)\b\s*:?\s+(.+)$/i,
  );
  const items = verb ? partsOf(verb[2], 2) : [];
  return items.length ? { head: "", items } : null;
}

const GENERIC = /\b(?:app|tool|site|website|product|service|platform|startup|thing|company|game)$/i;

/** "Our podcast is back" gives "Our podcast", for films without a product name. */
export function subjectIn(sentence: string): string {
  const found = sentence.match(/^((?:our|my|the)\s+[\w'’-]+(?:\s+[\w'’-]+)?)\s+(?:is|are|has|have|helps|lets|makes|that|which|comes|gets|will|now|opens|starts|launches|returns|turns|lands|ships)\b/i)?.[1] ?? "";
  return GENERIC.test(found) ? "" : capital(found);
}

const PROP_WORDS: [PropId, RegExp][] = [
  ["chart", /chart|graph|analytic|metric|number|growth|sales|revenue|report|dashboard|stat|data|perform/i],
  ["bubble", /chat|messag|comment|talk|convers|reply|support|email|inbox|\btext|slack|feedback|review/i],
  ["clock", /\b(?:time|minutes?|hours?|seconds?|fast|faster|quick|slow|wait|late|remind)/i],
  ["calendar", /calendar|schedul|meeting|book(?:ing|ed)?\b|appoint|week|month|day\b|event|plan/i],
  ["lock", /secur|privat|safe|password|encrypt|protect|lock|trust/i],
  ["coin", /\b(?:money|pay|price|cost|invoic|budget|bank|earn|bill|expens|cash)/i],
  ["box", /\b(?:box|ship|deliver|packag|parcel|orders?\b|stores?\b|shop|stock|warehouse|container|cargo|beans|coffee)/i],
  ["pin", /\b(?:maps?|location|places?|travel|trips?|routes?|nearby|city|local|address|port|gate)\b/i],
  ["search", /search|find|look(?:ing)? for|discover|browse/i],
  ["phone", /phone|mobile|\bapps?\b|\bios\b|android|pocket/i],
  ["people", /\b(?:team|people|friend|together|shar|communit|everyone|customer|users?\b|family|crew|collab)/i],
  ["photo", /photo|picture|image|camera|gallery|memor|snap/i],
  ["heart", /love|health|care|heart|wellbeing|happy|dating|favourite|favorite/i],
  ["bolt", /power|energy|instant|electric|charge|speed|automat|\bai\b/i],
  ["doc", /document|note|paper|form|contract|write|writing|clipboard|spreadsheet|list|file|\bpdf|page/i],
  ["cursor", /click|website|\bweb\b|design|button|tool|browser|build/i],
];

export function propFor(text: string, avoid?: PropId): PropId | undefined {
  return PROP_WORDS.find(([id, match]) => id !== avoid && match.test(text))?.[0];
}

const DECADES: Record<string, string> = { 5: "fifties", 6: "sixties", 7: "seventies", 8: "eighties", 9: "nineties" };
const DECADE =
  /\b(?:vintage|retro|the|early|late|mid|old|like|groovy|classic)[\s-]+(?:19)?[5-9]0['’]?s\b|\b(?:19)?[5-9]0['’]?s\b(?=[\s-]+(?:style|poster|look|vibe|era|movie|disco|aesthetic|design|retro|type|feel|inspired|print|advert|tv|sci|magazine|music|synth|arcade|neon|cartoon|comic|colou?rs?))/gi;

/** "70s poster" is a decade, "a 70s film" is a length. Spelling decades out keeps them apart. */
export const spellDecades = (text: string) =>
  text.replace(DECADE, (found) => found.replace(/(?:19)?([5-9])0['’]?s/i, (_, digit: string) => DECADES[digit]));

export function secondsIn(raw: string): number | null {
  const text = spellDecades(raw);
  const found = text.match(/(\d{1,3})\s*(?:-|\s)?\s*(?:s\b|secs?\b|seconds?\b)/i);
  if (found) return Math.min(90, Math.max(4, Number(found[1])));
  if (/\b(?:one|1)[ -]minute\b/i.test(text)) return 60;
  if (/\bhalf a minute\b/i.test(text)) return 30;
  return null;
}

export function tempoIn(text: string): number {
  if (/calm|slow|gentle|quiet|soft|relax|sooth|peace/i.test(text)) return 86;
  if (/fast|energetic|punchy|hype|high.?energy|loud|exciting|upbeat/i.test(text)) return 132;
  return 112;
}

/** A format asked for in words. The first brief needs clearer wording, since "stories" may be the product. */
export function formatIn(text: string, strict = false): "16:9" | "9:16" | "both" | null {
  const film = "(?:film|video|teaser|ad|clip|cut|version|format)";
  const tall = strict
    ? new RegExp(`9:16|\\b(?:vertical|portrait)\\s+(?:[\\w-]+\\s+)?${film}|\\bfor (?:tiktok|reels|stories|shorts)\\b`, "i").test(text)
    : /9:16|\bvertical\b|\bportrait\b|tiktok|\breels?\b|\bstories\b|\bshorts\b|phone (?:format|size|version)/i.test(text);
  const wide = strict ? /16:9/.test(text) : /16:9|landscape|widescreen|\bhorizontal\b|youtube/i.test(text);
  if ((strict ? /\bboth formats\b/i : /\bboth\b/i).test(text) || (tall && wide)) return "both";
  return tall ? "9:16" : wide ? "16:9" : null;
}
