import { lengthAsked } from "./length";

/**
 * Telling a story from a launch film, and what a story takes. A launch film
 * is what is made unless the words plainly ask for a story. Used before
 * sending, for the estimate, and by the server, which then asks for no product.
 * The engine reads the request itself and has the last word.
 */

const TALE =
  /\b(story|stories|storytelling|tale|anime|manhwa|manwha|manga|webtoon|donghua|xianxia|wuxia|cultivation|cartoon|animated short|legend|myth|fable|bedtime|fairy ?tale|poem|skit|episode)\b|\bin this (town|world|village|city|school|kingdom|sect|family|house)\b/i;
const LAUNCH =
  /\b(launch|product|ad|advert\w*|commercial|promo|brand film|saas|software|start-?up|web ?site|landing page|dashboard|feature|platform|plugin|api|brand|company|business|customers?)\b|\b(our|my|an?|the) ([\w-]+ ){0,2}(app|tool|shop|store|caf[eé]|bakery|restaurant|studio|agency|service|clinic|hotel|gym|stall|market|library|school|team)\b/i;

/** Whether a request asks for a story rather than a film about a product. */
export function tellsStory(text: string, product: boolean): boolean {
  if (product) return false;
  return TALE.test(text) && !(LAUNCH.test(text) && !/\bin this (town|world|village|city|school|kingdom|sect)\b/i.test(text));
}

/** A name for the film until the story has its own: the first few words that mean something. */
export function workingTitle(text: string): string {
  const quoted = text.match(/["“]([^"”]{3,40})["”]/)?.[1];
  const words = (quoted ?? text)
    .replace(/^(please\s+)?(make|create|generate|tell|write|give|show)( me| us)?\s+(an?|the)?\s*/i, "")
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 5)
    .join(" ");
  return (words.charAt(0).toUpperCase() + words.slice(1)).slice(0, 40) || "A story";
}

/** Seconds a line takes to say, so that a shot whose words were edited still has time for them. */
export function secondsToSay(lines: string[]): number {
  const said = lines.map((line) =>
    line
      .split(/\s+/)
      .filter(Boolean)
      .reduce((t, word) => t + 0.15 + Math.min(12, word.replace(/[^\p{L}\p{N}]/gu, "").length) * 0.036 + (/[.!?…]["”’)]*$/.test(word) ? 0.38 : /[,;:]["”’)]*$/.test(word) ? 0.2 : 0), 0),
  );
  return said.length ? 0.25 + said.reduce((a, b) => a + b, 0) + (said.length - 1) * 0.22 + 0.65 : 1.6;
}
