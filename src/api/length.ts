// A copy of the engine's packages/spec/src/length.ts, so that the app and the engine read a length the same way.
// How long a film was asked to be, in the words people use: "45 seconds", "a minute and a half", "1m30s", "between 2 and 3 minutes".
// A time inside the story ("60 seconds left to live", "every 30 seconds", "90s anime") is not the length of the film.

/** The shortest and longest film that can be made, in seconds. */
export const SHORTEST = 6;
export const LONGEST = 600;

const NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty five': 45, 'forty-five': 45, fifty: 50, sixty: 60, ninety: 90 };
// A spelled number stands apart from its unit: "a minute", but never the "a s" inside "as".
const N = `\\d+(?:\\.\\d+)?|(?:${Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join('|')})(?=[\\s-])`;
const value = (t: string) => NUMBERS[t.toLowerCase()] ?? Number(t);
const MIN = 'minutes?|mins?';
const SEC = 'seconds?|secs?';
const isMin = (unit: string) => /^m/i.test(unit);

interface Found { at: number; end: number; seconds: number; bare: boolean }
function find(text: string): Found[] {
	const out: Found[] = [];
	const each = (re: RegExp, seconds: (m: RegExpMatchArray) => number, bare = (_: RegExpMatchArray) => false) => { for (const m of text.matchAll(re)) out.push({ at: m.index, end: m.index + m[0].length, seconds: seconds(m), bare: bare(m) }); };
	each(/\bhalf\s+a\s+minute\b/gi, () => 30);
	each(new RegExp(`\\b(${N})\\s*-?\\s*(?:${MIN}|m)\\s*(?:and\\s+)?(${N})\\s*-?\\s*(?:${SEC}|s)\\b`, 'gi'), (m) => value(m[1]) * 60 + value(m[2]));
	each(new RegExp(`\\b(${N})\\s+and\\s+a\\s+half\\s+(${MIN})\\b`, 'gi'), (m) => (value(m[1]) + 0.5) * 60);
	each(new RegExp(`\\b(${N})\\s*(?:-|–|to|and|or)\\s*(${N})\\s*-?\\s*(${SEC}|${MIN})\\b`, 'gi'), (m) => ((value(m[1]) + value(m[2])) / 2) * (isMin(m[3]) ? 60 : 1));
	each(new RegExp(`\\b(${N})\\s*-?\\s*(${SEC}|${MIN})\\b(\\s+and\\s+a\\s+half)?`, 'gi'), (m) => (value(m[1]) + (m[3] && isMin(m[2]) ? 0.5 : 0)) * (isMin(m[2]) ? 60 : 1));
	each(/\b(\d+(?:\.\d+)?)\s*-?\s*s\b/gi, (m) => Number(m[1]), () => true); // "90s", which may be a decade
	// 1:30, but only where the words say it is a length: a time on a clock ("6:10") is not one
	each(/(?:(?:length|duration|runtime|make it|keep it)\s*:?\s*(\d{1,2}):([0-5]\d)\b)|\b(\d{1,2}):([0-5]\d)(?=\s*-?\s*(?:long|min(?:ute)?s?|video|film)\b)/gi, (m) => Number(m[1] ?? m[3]) * 60 + Number(m[2] ?? m[4]));
	// Of two that overlap, the longer reading is the right one.
	return out.filter((a) => a.seconds > 0 && !out.some((b) => b !== a && b.at <= a.at && b.end >= a.end && b.end - b.at > a.end - a.at));
}

const FILM = /\b(videos?|vids?|films?|movie|ad|advert|commercial|short|reel|clip|animation|trailer|teaser|promo|story|tale|episode|explainer|piece|long|length|duration|runtime)\b/i;
// How people hedge a length when they type fast: "like 10 sec", "maybe 20s", "10 sec ish", "15 seconds pls".
const HEDGED = /(^|[,.;:!?()\n–-]\s*)((maybe|like|say|something|smth|around|about|abt|roughly|kinda|approx|idk|so|ok|max|prob|probably|please|pls|make it|keep it|less than|under|up to|no more than|not more than|not longer than|no longer than|shorter than)\s+)*$/i;
const CLOSED = /^\s*-?\s*($|[,.;!?)\n]|(ish|or so|tops|pls|plz|please|thx|thanks|total|max|maximum|long|vertical|horizontal|square|portrait|landscape|video|vid|film|is (fine|enough|ok|good))\b)/i;
/** How much the words around a time say it is the length of the film. */
function weigh(text: string, f: Found): number {
	const [before, after] = [text.slice(Math.max(0, f.at - 40), f.at), text.slice(f.end, f.end + 40)];
	if (f.bare && (/\bthe\s*$/i.test(before) || /^\s*(style|anime|era|vibes?|kids?|music|retro|aesthetic|look)/i.test(after))) return -10; // "90s anime"
	let score = 0;
	// "(8 s)" in a list of shots is how long that shot is, not the film.
	if (/\(\s*$/.test(before) && /^\s*\)/.test(after)) return -10;
	if (/\b(every|each|per|after|within|next|only|just|left|has|have|had|with|lives?|lived|lasts?|lasted|holds?|waits?|for the)\s*(a\s+)?$/i.test(before) || /^\s*(left\b|to live|ago|later|before|after\b|of (life|air|time))/i.test(after)) score -= 4;
	if (FILM.test(after.slice(0, 28)) || FILM.test(before.slice(-28))) score += 2;
	if (HEDGED.test(before) && CLOSED.test(after)) score += 2;
	if (/\b(make (it|this|the video|the film)|keep (it|this)|about|around|approximately|approx|roughly|nearly|under|over|at least|up to|maximum|minimum|max|min|length|duration|between|be|lasting|of)\s*:?\s*(a\s+)?$/i.test(before)) score += 1;
	const sentence = text.slice(0, f.at).split(/[.!?\n]/).at(-1)!.trim();
	if (/\bin\s*$/i.test(before) && !/\b(which|who|that)\s+(\w+\s+){1,3}in\s*$/i.test(before) && /^\s*($|[.!])/.test(after) && /^(please\s+)?(explain|tell|show|teach|make|create|summari[sz]e|describe)\b/i.test(sentence)) score += 1;
	// "Explain in 45 seconds how it works", "In 20 seconds, show our app": the time belongs to the telling.
	if (/^(please\s+)?((can|could) you\s+)?(explain|tell|show|teach|describe|present|introduce|sum up|summari[sz]e)(\s+(me|us|it|this|that|them|people|everyone))?\s+in$/i.test(sentence)) score += 2;
	if (/^in$/i.test(sentence) && /^\s*,?\s*(please\s+)?(explain|tell|show|teach|make|create|describe|present|introduce|sum)\b/i.test(after)) score += 2;
	return score;
}

/** The length asked for, in seconds, or nothing when none is named. A brief is read where it says what was asked. */
export function lengthAsked(brief: string): number | undefined {
	const text = /## What was asked\s+([\s\S]*?)(?=\n## |$)/.exec(brief)?.[1] ?? brief;
	const best = find(text).map((f) => ({ f, w: weigh(text, f) })).filter((x) => x.w >= 1).sort((a, b) => b.w - a.w || b.f.at - a.f.at)[0];
	return best && Math.min(LONGEST, Math.max(SHORTEST, Math.round(best.f.seconds)));
}
