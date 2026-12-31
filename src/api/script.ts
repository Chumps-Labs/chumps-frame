// A copy of the engine's packages/spec/src/script.ts, so that the app knows a script when it is sent one.
// A screenplay, read as it is written: who is in it, its scenes, and every line that is spoken. A film made from a script keeps the
// writer's words; only the pictures are the engine's to find.
export interface ScriptLine { by: string; text: string; how: 'says' | 'whispers' | 'shouts'; /** heard over the picture, not spoken in it */ over: boolean }
export interface ScriptScene { heading: string; text: string; lines: ScriptLine[] }
export interface ScriptPerson { id: string; name: string; about: string }
export interface Script { title: string; front: string; people: ScriptPerson[]; scenes: ScriptScene[]; notes: string }

const SAY = /^[ \t]*([A-Z][A-Z0-9 .'’-]{0,30}?)[ \t]*(\(([^)\n]{0,30})\))?[ \t]*:[ \t]*(\S.*)$/gm;
const NOT_SPEAKERS = /^(INT|EXT|SCENE|CUT|FADE|NOTE|NOTES|TITLE|SFX|SOUND|MUSIC|CAMERA|STYLE|PRODUCT|CTA|SHOT|TAGLINE|LOGLINE|CHARACTERS|CAST|DURATION|FORMAT|LOCATION|TIME|SETTING|VISUAL|AUDIO|DIALOGUE|ACTION|CHAI)$/;
const HEADING = /^[ \t]*(?:#{1,4}[ \t]*)?(?:\d{1,2}[.)][ \t]*)?(?:(?:INT|EXT|INT\.?\/EXT|I\/E)\b\.?[^\n]*|(?:SCENE|Scene)[ \t]+\d+[^\n]*)$/gm;
const NOTES = /^[ \t]*(?:#{1,4}[ \t]*)?(?:master (?:production )?prompt|production (?:prompt|tips|notes)|shot[- ]by[- ]shot[^\n]{0,30}|character lock|visual style|style notes?|avoid|notes?|technical notes)[ \t]*:?[ \t]*$/im;

const speakerOf = (s: string) => s.replace(/\s+/g, ' ').trim();
const spoken = (text: string): { text: string; how: ScriptLine['how'] } => {
	const asides = [...text.matchAll(/\(([^)]*)\)/g)].map((m) => m[1].toLowerCase()).join(' ');
	const how = /whisper|barely|quiet|soft|under|breath/.test(asides) ? 'whispers' : /shout|yell|scream/.test(asides) ? 'shouts' : 'says';
	return { text: text.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').replace(/^["“](.*)["”]$/, '$1').trim(), how };
};
/** Every spoken line in a piece of a script. */
export function linesIn(block: string): ScriptLine[] {
	return [...block.matchAll(SAY)].flatMap((m) => {
		const who = speakerOf(m[1]);
		if (NOT_SPEAKERS.test(who.replace(/[.'’-]/g, ''))) return [];
		const aside = (m[3] ?? '').toLowerCase();
		const said = spoken(m[4]);
		const over = /v\.?o\.?|voice.?over|o\.?s\.?|off/.test(aside) || /^(NARRATOR|V\.?O\.?|VOICEOVER)$/.test(who);
		return said.text ? [{ by: who, text: said.text, how: said.how, over }] : [];
	});
}
/** Whether a text is a script: two or more people speaking, at least four lines. */
export function looksLikeScript(text: string): boolean {
	const lines = linesIn(text);
	return lines.length >= 4 && new Set(lines.map((l) => l.by)).size >= 2;
}
const idOf = (name: string) => (name.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').trim().split(/\s+/)[0] || 'p').slice(0, 14);

export function parseScript(source: string): Script | undefined {
	const text = (/## What was asked\s+([\s\S]*?)(?=\n## (?:Notes on the look|Rules)[ \t]*\n|$)/.exec(source)?.[1] ?? source).replace(/\r/g, '');
	if (!looksLikeScript(text)) return undefined;
	const heads = [...text.matchAll(HEADING)];
	const first = heads[0]?.index ?? text.search(SAY);
	const after = text.slice(first);
	const cut = NOTES.exec(after)?.index;
	const body = cut === undefined ? after : after.slice(0, cut);
	const notes = cut === undefined ? '' : after.slice(cut);
	const front = text.slice(0, first).trim();
	const marks = [...body.matchAll(HEADING)].map((m) => m.index);
	const starts = marks.length ? marks : [0];
	const scenes = starts.map((at, i): ScriptScene => {
		const block = body.slice(at, starts[i + 1] ?? body.length).trim();
		return { heading: block.split('\n')[0].replace(/^[#\s]*(\d{1,2}[.)]\s*)?/, '').trim(), text: block, lines: linesIn(block) };
	}).filter((s) => s.text);

	// Who is in it: those the script describes, and anyone else who speaks.
	const section = /^[ \t]*(?:#{1,4}[ \t]*)?(?:characters|cast)[ \t]*:?[ \t]*$([\s\S]*?)(?=^[ \t]*(?:#{1,4}[ \t]*)?(?:the )?script[ \t]*:?[ \t]*$|$(?![\s\S]))/im.exec(front)?.[1] ?? '';
	const people: ScriptPerson[] = [...section.matchAll(/^[ \t]*[-•*]?[ \t]*(\p{Lu}[\p{L}'’.]+(?:[ \t]+\p{Lu}[\p{L}'’.]+){0,3})[ \t]*[,:(—–-][ \t]*(.*)$/gmu)].map((m) => ({ id: idOf(m[1]), name: m[1].trim(), about: m[2].trim() }));
	const find = (speaker: string) => { const s = speaker.toLowerCase(); return people.find((p) => p.id === idOf(speaker)) ?? people.find((p) => p.name.toLowerCase().split(/\s+/).some((w) => s.split(/\s+/).includes(w))); };
	for (const scene of scenes) for (const l of scene.lines) {
		if (/^(NARRATOR|V\.?O\.?|VOICEOVER)$/.test(l.by)) { l.by = 'narrator'; continue; }
		let p = find(l.by);
		if (!p) { p = { id: idOf(l.by), name: l.by.split(/\s+/).map((w) => w[0] + w.slice(1).toLowerCase()).join(' '), about: '' }; people.push(p); }
		l.by = p.id;
	}
	// A line per person in the notes ("KAMALA: Indian woman, 63, …") says how they look.
	for (const m of notes.matchAll(/^[ \t]*[-•*]?[ \t]*([A-Z][A-Z '’-]{1,24})[ \t]*(?:\([^)]*\))?[ \t]*:[ \t]*(.+)$/gm)) { const p = find(m[1]); if (p) p.about = `${p.about} Looks: ${m[2].trim()}`.trim(); }
	const unique = people.filter((p, i) => people.findIndex((q) => q.id === p.id) === i);
	const title = (text.split('\n').find((l) => l.trim()) ?? 'Untitled').replace(/^#+\s*/, '').split(/\s*[—–:|]\s*/)[0].trim().slice(0, 60);
	return { title, front, people: unique, scenes, notes: notes.trim() };
}
