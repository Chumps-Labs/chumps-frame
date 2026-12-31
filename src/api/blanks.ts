/**
 * A request pasted from a template often still has its blanks: "[PRODUCT NAME]". A film made from one is a film
 * about nothing, so the blanks that decide what the film is about are asked for before any work starts.
 */

const BLANK = /\[\s*([A-Z][A-Z0-9 ,/&'’._-]{2,50}?|(?:[Yy]our|[Ii]nsert|[Aa]dd|[Ee]nter)\s[^\]\n]{2,40}?|[A-Z][a-z]+(?: [A-Za-z]+){0,3} (?:Name|name|Here|here))\s*\]|\{\{\s*([^}\n]{2,40}?)\s*\}\}/g;
/** Directions in brackets that are not blanks. */
const DIRECTIONS = /^(CUT|CUT TO|BEAT|PAUSE|SFX|VFX|VO|V\.O\.|MUSIC|FADE IN|FADE OUT|SCENE|SILENCE|NOTE|INT|EXT|END|LOGO|MONTAGE)$/i;
/** Without these there is no saying what the film is about. */
const ESSENTIAL = /^(product|company|brand|app|startup|service|project)( name)?$|^name$|category|description|what it (is|does)/i;

interface Blank { token: string; label: string }

export function blanksIn(text: string): Blank[] {
  const seen = new Map<string, Blank>();
  for (const m of text.matchAll(BLANK)) {
    const label = (m[1] ?? m[2]).trim().replace(/^(your|insert|add|enter)\s+/i, "").replace(/\s+here$/i, "");
    if (!DIRECTIONS.test(label)) seen.set(m[0], { token: m[0], label });
  }
  return [...seen.values()];
}

const loose = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "[\\s_-]*");

/** What a reply gives for a blank, written as "Product name: Nimbus" or "[PRODUCT NAME] = Nimbus". */
function given(replies: string, blank: Blank): string | undefined {
  const named = new RegExp(`(?:^|[\\n.;])\\s*(?:${loose(blank.token)}|\\[?\\s*${loose(blank.label)}\\s*\\]?)\\s*(?:[:=]|is\\b|—|–|-(?=\\s))\\s*([^\\n;]{1,300}?)\\s*(?=$|[\\n;]|\\.\\s+[A-Z][\\w ]{2,30}[:=])`, "i");
  return named.exec(replies)?.[1]?.replace(/\.$/, "");
}

export type Filled = { ask: string } | { text: string };

/** The request with its blanks filled from the replies that followed it, or the question to put to the person first. */
export function fillBlanks(messages: string[]): Filled {
  const joined = messages.join("\n");
  const at = messages.findLastIndex((m) => blanksIn(m).length > 0);
  if (at < 0) return { text: joined };
  const template = messages.slice(0, at + 1).join("\n");
  const replies = messages.slice(at + 1).join("\n");
  const blanks = blanksIn(template);
  const invent = /\b(invent|make (it|them|something) up|you (choose|decide|write them))\b/i.test(replies);
  let text = template;
  const open: Blank[] = [];
  for (const blank of blanks) {
    const value = given(replies, blank);
    if (value) text = text.replaceAll(blank.token, value);
    else open.push(blank);
  }
  // Any answer in the person's own words will do: the model reads it with the template.
  const needed = open.filter((b) => ESSENTIAL.test(b.label));
  if (needed.length && !replies.trim()) {
    const list = (xs: Blank[]) => xs.map((b) => b.token).join(", ");
    const rest = open.filter((b) => !needed.includes(b));
    return {
      ask: `Your template still has ${open.length === 1 ? "a blank" : "blanks"}, and without ${needed.length === 1 ? "this one" : "these"} I would be guessing what the film is about: ${list(needed)}. Tell me in any words, for example “${needed[0].label.toLowerCase()}: …”.${rest.length ? ` I can write the others myself (${list(rest.slice(0, 6))}${rest.length > 6 ? ", …" : ""}).` : ""} Or say “invent it” for a made-up product.`,
    };
  }
  const note = open.length
    ? invent
      ? `\nThe blanks still in brackets are yours to invent: make up one believable, fictional product and keep to it.`
      : `\nAny blank still in brackets: write it yourself from what is said here, and invent no facts, numbers or claims.`
    : "";
  return { text: [text, replies, note].filter((s) => s.trim()).join("\n") };
}
