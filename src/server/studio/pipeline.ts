import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, join, relative } from "node:path";
import { z } from "zod";
import { findName, withoutLinks } from "@/api/mock/words";
import type { EngineBrand, EngineData, EngineShot, EngineVideo, PlanRequest, RenderedFile, RenderRequest, RunResult } from "@/api/studioTypes";
import { lengthAsked } from "@/api/length";
import { lookFor, styleFor } from "@/api/looks";
import { AI_SHORT, FILM_STEPS, planSteps, step } from "@/api/progress";
import { parseScript } from "@/api/script";
import { tellsStory, workingTitle } from "@/api/story";
import type { Attachment, SiteFacts } from "@/api/types";
import type { Format } from "@/presets/styles";
import { readSite } from "@/server/readSite";
import { complete, jsonIn, needsThem, settle, type Msg } from "./ai";
import { applyBoard, boardFrom, formatsOf, secondsOf } from "./convert";
import { command, folderOf, guide, must, remember, type Outcome } from "./engine";
import { sleep } from "./local";
import type { Run } from "./runs";
import { openSession, type Session } from "./sessions";
import { begun, finished, toResume } from "./unfinished";

/** The work behind "Send" and "Render the film", one engine command at a time. */

interface Model {
  url: string;
  model: string;
}

/** The stages of a local model's plan, as the engine names them. */
const STAGES: Record<string, [string, string]> = {
  style: ["look", "Choosing a look"],
  treatment: ["treatment", "Writing the treatment"],
  structure: ["shotlist", "Listing the shots"],
  film: ["film", "Writing the film"],
  look: ["review", "Looking over its storyboard"],
};

/** Turns the engine's progress lines into steps and plain words. */
function follow(run: Run, session: Session, began = "") {
  let stage = began;
  return (line: string) => {
    // An AI on this computer makes one film at a time, and the plans a few side by side.
    if (line === "queued") {
      if (stage !== "queued") run.waits(step("wait", "Waiting for the film before this one"));
      stage = "queued";
      return;
    }
    // A picture that was given is looked at before it becomes a screen or a thing: that is part of adding it.
    if (/^\d\d-picture-/.test(line)) return;
    // A film is made page by page: "07-stage-03: Staging the shots, part 3 of 5".
    const page = line.match(/^(?:\d\d[a-z]?-([a-z]+)(?:-[\w-]+)?|(change)-[\w-]+): (.*)$/);
    if (page) {
      const kind = page[1] ?? page[2];
      const [, at, total] = page[3].match(/(?:scene|part) (\d+) of (\d+)/) ?? page[3].match(/\((\d+) of (\d+)\)/) ?? [];
      if (kind !== stage) {
        stage = kind;
        if (kind === "change") run.step(step("change", `Changing the film with ${AI_SHORT[session.ai]}`, session.ai));
        else run.step(step(`film-${kind}`, FILM_STEPS[kind] ?? "Making the change you asked for", session.ai, total ? Number(total) : 1));
      }
      if (page[3].includes("(done before)")) run.kept();
      if (total) run.units(Number(total));
      if (at) run.progress((Number(at) - 1) / Number(total));
      return run.detail(page[3] === FILM_STEPS[kind] ? "" : page[3]);
    }
    const staged = line.match(/^(style|treatment|structure|film|look): (.*)$/);
    if (staged) {
      const [kind, label] = STAGES[staged[1]];
      if (kind !== stage) {
        stage = kind;
        run.step(step(kind, label, session.ai));
      }
      const round = Number(staged[2].match(/^round (\d+)/)?.[1]);
      if (round > 1) return run.detail(`Correcting what the checker found, try ${round}`);
      if (staged[1] === "look") return run.detail(staged[2].startsWith("drawing") ? "Drawing its own storyboard" : "Comparing its storyboard with the brief");
      return run.detail("");
    }
    const planned = line.match(/^round (\d+): (\d+) problems/);
    if (planned) return run.detail(Number(planned[2]) ? `Fixing ${planned[2]} problems the checker found` : "Checking the plan");
    const writing = line.match(/: (draft|fix|look|notes), round (\d+), asking/);
    if (writing) {
      const words = { draft: "Writing the drawing", fix: `Fixing the drawing, try ${writing[2]}`, look: "Looking at its own frames", notes: "Redrawing as you asked" };
      return run.detail(words[writing[1] as keyof typeof words]);
    }
    const checked = line.match(/: version (\d+), .*?(\d+) problems/);
    if (checked) return run.detail(`Version ${checked[1]}: ${checked[2]} problems to fix`);
    if (line.includes("it says it is done")) return run.detail("The drawing is finished");
  };
}

/** Runs an engine command that asks a model, and reports the model's own complaint when there is one. */
async function asked<T>(session: Session, run: Run, name: string, input: object): Promise<Outcome<T>> {
  session.failure = undefined;
  try {
    const outcome = await command<T>(name, input, { signal: run.signal, onProgress: follow(run, session, "change" in input ? "change" : ""), lane: session.local ? "local" : "plans" });
    if (outcome.status === "problems" && session.failure) throw new Error(session.failure);
    return outcome;
  } catch (error) {
    if (run.signal.aborted) throw error;
    if (session.failure) throw new Error(session.failure);
    // The engine names its own page and what was wrong with the answer. That is for the log; a person needs to know what to do.
    if ((error as Error).message.startsWith("the model gave no usable answer")) {
      console.warn((error as Error).message);
      const who = AI_SHORT[session.ai];
      throw new Error(`${who.charAt(0).toUpperCase()}${who.slice(1)} gave answers that could not be used. Everything made before that is kept: press Retry to ask again, or pick another model.`);
    }
    throw error;
  }
}

const readVideo = async (dir: string) => JSON.parse(await readFile(join(dir, "video.json"), "utf8")) as EngineVideo;
const readBrand = async (dir: string) => JSON.parse(await readFile(join(dir, "brand.json"), "utf8")) as EngineBrand;

/** `at` is when the film was like this: the things it shows are put back as they were then. */
const save = (project: string, file: "video.json" | "brand.json", value: unknown, at?: string) =>
  must("save", { project, file, text: JSON.stringify(value, null, 2), ...(at && { as: at }) });

/** A project's screens, by the name a video refers to them. */
async function screenNames(dir: string): Promise<string[]> {
  try {
    return Object.keys(JSON.parse(await readFile(join(dir, "screens.json"), "utf8")) as object);
  } catch {
    return [];
  }
}

/* ---------------------------------------------------------------- pictures */

/** Width and height from a PNG or JPEG's own header. */
function sizeOf(data: Buffer): { w: number; h: number } {
  if (data.readUInt32BE(0) === 0x89504e47) return { w: data.readUInt32BE(16), h: data.readUInt32BE(20) };
  for (let i = 2; i + 9 < data.length; ) {
    const marker = data[i + 1];
    const length = data.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { h: data.readUInt16BE(i + 5), w: data.readUInt16BE(i + 7) };
    i += 2 + length;
  }
  return { w: 1280, h: 800 };
}

/** What the pictures that were given became: screens of the product, and things in 3D. */
interface Given {
  screens: string[];
  things: string[];
}

/** The person's product pictures. A video gives a few of its frames. */
function productPictures(attachments: Attachment[]): string[] {
  return attachments
    .filter((a) => a.use === "product")
    .flatMap((a) => {
      const all = a.pictures.map((p) => p.data);
      return a.kind === "video" && all.length > 3 ? [all[0], all[Math.floor(all.length / 2)], all.at(-1)!] : all;
    })
    .slice(0, 4);
}

/** The engine looks at every picture: a screenshot becomes a screen, and a photograph of the product the product itself, in 3D. */
async function addPictures(run: Run, session: Session, ask: Model, project: string, dir: string, pictures: string[]): Promise<Given> {
  const given: Given = { screens: [], things: [] };
  await mkdir(join(dir, "uploads-src"), { recursive: true });
  const have = (await screenNames(dir)).filter((n) => n.startsWith("screen-")).length;
  for (const [i, data] of pictures.entries()) {
    const m = data.match(/^data:image\/(png|jpeg|webp);base64,(.+)$/);
    if (!m) continue;
    const bytes = Buffer.from(m[2], "base64");
    const image = join(dir, "uploads-src", `${randomUUID().slice(0, 8)}.${m[1] === "jpeg" ? "jpg" : m[1]}`);
    await writeFile(image, bytes);
    const name = `screen-${have + i + 1}`;
    run.detail(`Picture ${i + 1} of ${pictures.length}`);
    try {
      const got = await asked<{ shows?: string; name?: string; what?: string }>(session, run, "picture", { project, image, name, ...ask });
      if (got.data?.shows && got.data.shows !== "screen" && got.data.name) {
        if (got.data.shows === "product") given.things.push(got.data.name.replaceAll("-", " "));
        continue;
      }
      if ((await screenNames(dir)).includes(name)) {
        given.screens.push(name);
        continue;
      }
    } catch (error) {
      if (run.signal.aborted) throw error;
      console.warn("A picture was not understood:", (error as Error).message.slice(0, 300));
    }
    const { w, h } = sizeOf(bytes);
    await must("screenshot", { project, image, name, regions: JSON.stringify([{ name: "screen", x: 0, y: 0, w, h }]), replace: true });
    given.screens.push(name);
  }
  return given;
}

/* ---------------------------------------------------------------- the brief */

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const naming = z.object({ name: z.string().max(60), primary: hex, accent: hex, ink: hex, paper: hex });

/** The product's name and a palette for it, chosen by the AI when no website gave them. */
async function nameAndColours(run: Run, session: Session, request: PlanRequest, brief: string, picture?: string) {
  const messages: Msg[] = [
    {
      role: "system",
      content:
        'You prepare a brand kit for a launch film. Answer with JSON only: {"name": string, "primary": "#RRGGBB", "accent": "#RRGGBB", "ink": "#RRGGBB", "paper": "#RRGGBB"}. name is the product or brand exactly as the person calls it, also where it only follows what the thing is ("my bakery olive" is called Olive) (never invent one; "" if not given; if they say there is none yet, or leave it to you, what it is in one or two plain words, such as "Coffee Shop"). primary is the main brand colour, accent a second one, ink near-black, paper near-white, with strong contrast. Use colours the person names; otherwise those of the product in the picture, if there is one; otherwise ones that suit this product. Avoid the violet-to-neon look.',
    },
    { role: "user", content: picture ? [{ type: "text", text: `${brief}\n\nThe picture they gave of it is attached. A name that can be read on it is its name.` }, { type: "image_url", image_url: { url: picture } }] : brief },
  ];
  try {
    const answer = await complete(request.ai, messages, { signal: run.signal, need: "least", watch: session }).catch((error) => {
      // Some models read words only.
      if (!picture || run.signal.aborted || needsThem((error as Error).message)) throw error;
      return complete(request.ai, [messages[0], { role: "user", content: brief }], { signal: run.signal, need: "least", watch: session });
    });
    const found = naming.parse(jsonIn(answer));
    return { name: found.name.trim().slice(0, 40), colours: { primary: found.primary, accent: found.accent, ink: found.ink, paper: found.paper } };
  } catch (error) {
    if (run.signal.aborted || needsThem((error as Error).message)) throw error;
    console.warn("Name and colours:", (error as Error).message);
    run.skip("kept the default colours");
    return null;
  }
}

function briefFor(request: PlanRequest & { palette?: string[] }, name: string, site: SiteFacts | null, given: Given) {
  const looks = request.attachments.filter((a) => a.use === "look");
  const likes = looks.map((a) => a.note.trim() || a.name).filter(Boolean);
  const section = (title: string, body: string[]) => (body.length ? [`## ${title}`, ...body, ""] : []);
  return [
    `# Brief: ${name || "a product"}`,
    "",
    "## What was asked",
    request.text.trim() || "Make a launch film from the product's own pages and pictures.",
    "",
    ...section(
      site ? `Facts from ${site.host}` : "Facts",
      site ? [`- Title: ${site.title}`, `- Description: ${site.description}`, ...site.headings.slice(0, 12).map((h) => `- Heading: ${h}`)] : [],
    ),
    ...section("About the project (true for every film in it)", request.about?.trim() ? [request.about.trim()] : []),
    ...section("The product itself", given.things.length ? [`It is in this project in 3D, made from their own photograph: ${given.things.join(", ")}. It is the main thing of the film.`] : []),
    ...section("The product's screens", given.screens.length ? [`Real screens of the product are in this project: ${given.screens.join(", ")}. Show the product with them.`] : []),
    ...section("Looks they like (for style only, not facts)", [...likes.map((l) => `- ${l}`), ...(request.palette?.length ? [`- Colours seen in their references: ${request.palette.slice(0, 5).join(", ")}`] : [])]),
    "## Rules",
    "- Use only the facts above. Never invent numbers, customers, quotes or claims.",
    "- Music and sound are made for the film; no existing songs.",
    `- Formats: ${formatsOf(request.format).join(" and ")}.`,
  ].join("\n");
}

/* ---------------------------------------------------------------- checks and pictures */

interface Finding {
  level: string;
  format: string;
  shot?: string;
  problem: string;
  fix: string;
}

async function errorsIn(project: string, signal: AbortSignal): Promise<string[]> {
  const outcome = await command<{ findings?: Finding[] }>("check", { project, quick: true }, { signal });
  return (outcome.data?.findings ?? []).filter((f) => f.level === "error").map((f) => `${f.shot ? `shot "${f.shot}": ` : ""}${f.problem} (${f.fix})`);
}

/** Looks at the real frames once the film is made, and puts right what cannot be read, so that a storyboard that is shown is a film that renders. */
async function makeReady(run: Run, project: string): Promise<void> {
  await command("fix", { project }, { signal: run.signal });
}

/** Repairs what the engine can repair safely, and returns what is left. */
async function checkAndFix(run: Run, project: string): Promise<string[]> {
  let errors = await errorsIn(project, run.signal);
  if (errors.length) {
    await command("fix", { project }, { signal: run.signal });
    errors = await errorsIn(project, run.signal);
  }
  return errors;
}

const stillUrl = async (project: string, dir: string, file: string) =>
  `/api/studio/files/${project}/${relative(dir, file).split(/[\\/]/).map(encodeURIComponent).join("/")}`;

/** One real frame per shot. With `redo`, only those are drawn again and the rest are copied over. */
export async function makeStills(
  project: string,
  dir: string,
  video: EngineVideo,
  o: { signal?: AbortSignal; redo?: string[]; keep?: Record<string, string> } = {},
): Promise<Record<string, string>> {
  const out = join(dir, "stills", randomUUID().slice(0, 8));
  await mkdir(out, { recursive: true });
  if (o.redo && o.keep) {
    for (const url of Object.values(o.keep)) {
      const file = join(dir, ...url.split(`/api/studio/files/${project}/`)[1].split("/").map(decodeURIComponent));
      await copyFile(file, join(out, basename(file))).catch(() => {});
    }
  }
  const format = video.formats?.[0] ?? "16:9";
  const data = await must<{ shots: { id: string; picture: string }[] }>(
    "storyboard",
    { project, format, out, ...(o.redo?.length && { shots: o.redo.join(",") }) },
    { signal: o.signal },
  );
  return Object.fromEntries(await Promise.all(data.shots.map(async (s) => [s.id, await stillUrl(project, dir, s.picture)] as const)));
}

/* ---------------------------------------------------------------- changes in words */

/** Changes video.json as asked, checking each answer with the engine and handing back what is wrong. */
async function revise(run: Run, session: Session, request: PlanRequest, project: string, dir: string) {
  const before = await readFile(join(dir, "video.json"), "utf8");
  const brief = await readFile(join(dir, "brief.md"), "utf8").catch(() => "");
  const messages: Msg[] = [
    {
      role: "system",
      content: [
        "You edit video.json for Chumps Motion. Make the change asked for and answer with the whole video.json and nothing else.",
        "Keep everything that was not mentioned. Use only facts from the brief and the request. Use only built-in shot types, and screen names exactly as listed.",
        "",
        await guide("spec"),
        // Other AIs may be asked to change a story that the local model wrote.
        ...(before.includes('"type": "story"') ? ["", await guide("story")] : []),
      ].join("\n"),
    },
    {
      role: "user",
      content: `## The brief\n${brief}\n\n## Screens\n${(await screenNames(dir)).join(", ") || "none"}\n\n## The video.json now\n${before}\n\n## The change asked for\n${request.text}`,
    },
  ];
  const want = lengthAsked(request.text);
  if (want) messages[1] = { role: "user", content: `${messages[1].content as string}\n\nThe film must end up about ${want} seconds long: add or remove shots and beats until it is.` };
  let problems = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    run.detail(attempt > 1 ? `Try ${attempt}: ${problems.slice(0, 120)}` : "");
    const answer = await complete(request.ai, messages, { signal: run.signal, watch: session });
    try {
      const next = jsonIn(answer) as EngineVideo;
      next.formats = formatsOf(request.format);
      await save(project, "video.json", next);
      const errors = await checkAndFix(run, project);
      const long = want ? secondsOf(next) : 0;
      if (want && Math.abs(long - want) > Math.max(4, want * 0.2)) errors.push(`the film is ${long} s long and ${want} s was asked`);
      if (!errors.length) return;
      problems = errors.join("; ");
    } catch (error) {
      if (run.signal.aborted) throw error;
      problems = (error as Error).message;
    }
    messages.push({ role: "assistant", content: answer }, { role: "user", content: `That has these problems:\n${problems}\n\nAnswer with the whole corrected video.json only.` });
  }
  await writeFile(join(dir, "video.json"), before);
  throw new Error(`That change could not be made cleanly: ${problems.slice(0, 500)}`);
}

async function change(run: Run, request: PlanRequest, session: Session, ask: Model, previous: EngineData): Promise<RunResult> {
  const project = previous.project;
  const dir = await folderOf(project);
  // Start from the version on screen, which may be an earlier one.
  await save(project, "brand.json", previous.brand);
  await save(project, "video.json", previous.video, previous.at);
  if (previous.video.drawn || previous.video.story) return { ask: "This film was made with an older version, so I can only show it. Start a new film with the same words and I will make it again." };
  if (previous.video.shots.some((s) => s.type === "stage")) return changeStaged(run, request, session, ask, previous, dir);
  const drawn = previous.video.shots.some((s) => s.type === "custom");
  const pictures = drawn ? [] : productPictures(request.attachments);
  let redo: string[] | undefined;

  const number = Number(request.text.match(/shot\s*#?\s*(\d{1,2})/i)?.[1]);
  const shot = previous.video.shots[number - 1];
  // A capable model takes a change said in any words; a small local one is told which shot.
  if (drawn && !number && request.ai !== "qwen") return changeDrawn(run, request, session, ask, previous, dir);
  if (drawn && (!shot || shot.type !== "custom")) {
    return { ask: "Which drawn shot should change? Say its number, for example “shot 2: bigger letters”. Words and lengths of plain shots can be edited in the storyboard." };
  }
  const shape = { ai: request.ai, change: true, link: false, pictures: pictures.length, drawn, lookChosen: false, shots: previous.video.shots.length };
  run.plan(planSteps(shape));

  if (drawn) {
    run.step(step("shot", `Redrawing shot ${number} with ${AI_SHORT[request.ai]}`, request.ai));
    const outcome = await asked(session, run, "write", { project, shot: shot.id, notes: request.text, rounds: 4, looks: 1, ...ask });
    if (outcome.status !== "done") throw new Error(`Shot ${number} could not be redrawn: ${outcome.text?.slice(0, 400)}`);
    redo = [shot.id];
  } else {
    if (pictures.length) {
      run.step(step("screens", "Adding your pictures", request.ai, pictures.length));
      await addPictures(run, session, ask, project, dir, pictures);
    }
    run.step(step("change", `Changing the storyboard with ${AI_SHORT[request.ai]}`, request.ai));
    await revise(run, session, request, project, dir);
  }

  run.step(step("stills", "Making the storyboard pictures", undefined, redo ? redo.length : previous.video.shots.length));
  const video = await readVideo(dir);
  const brand = await readBrand(dir);
  const stills = redo
    ? await makeStills(project, dir, video, { signal: run.signal, redo, keep: previous.stills })
    : await makeStills(project, dir, video, { signal: run.signal });
  const engine: EngineData = { project, video, brand, stills, at: new Date().toISOString() };
  return {
    name: brand.name,
    board: boardFrom(engine, request.style),
    reply: `Done: ${video.shots.length} shots, ${secondsOf(video)} seconds. Change any line, then render the film.`,
  };
}

/** A film drawn by a capable model, changed in words: a new length means directing it again; anything else redraws the shots it touches. */
async function changeDrawn(run: Run, request: PlanRequest, session: Session, ask: Model, previous: EngineData, dir: string): Promise<RunResult> {
  const { project } = previous;
  const { ai } = request;
  const look = lookFor(request.style);
  const wanted = lengthAsked(request.text);
  const now = secondsOf(previous.video);
  let redo: string[] | undefined;
  const notes: string[] = [];
  if (wanted && Math.abs(wanted - now) > Math.max(3, now * 0.15)) {
    const brief = await readFile(join(dir, "brief.md"), "utf8");
    await must("brief", { project, text: `${brief.trimEnd()}\n\n## What to change\n${request.text.trim()}\n` }, { signal: run.signal });
    run.plan(planSteps({ ai, change: false, link: false, pictures: 0, drawn: false, lookChosen: Boolean(look), seconds: wanted }).slice(2));
    const made = await asked<{ written?: string | null }>(session, run, "cloud", { project, ...ask, seconds: wanted, fresh: true, parallel: 4, ...(look && { look: look.look }) });
    if (!made.data?.written) throw new Error(`The film could not be directed again. ${made.text?.slice(-400) ?? ""}`);
  } else {
    const listed = previous.video.shots.map((s, i) => `${i + 1}. ${(s as { shows?: string }).shows ?? s.type}`).join("\n");
    const answer = await complete(
      ai,
      [
        { role: "system", content: 'A film is to be changed. Say which of its shots the change touches, all of them if it is about the whole film. Answer with JSON only: {"shots": [numbers]}.' },
        { role: "user", content: `The shots:\n${listed}\n\nThe change asked: ${request.text}` },
      ],
      { signal: run.signal, need: "least", watch: session },
    );
    const said = (jsonIn(answer) as { shots?: unknown[] }).shots ?? [];
    const picked = previous.video.shots.map((s, i) => ({ s, n: i + 1 })).filter(({ s, n }) => s.type === "custom" && said.map(Number).includes(n));
    if (!picked.length) return { ask: "Which shot should change? Say its number, for example “shot 2: bigger letters”." };
    const plan = picked.map(({ n }) => step("shot", `Redrawing shot ${n} with ${AI_SHORT[ai]}`, ai));
    run.plan([...plan, step("stills", "Making the storyboard pictures", undefined, picked.length)]);
    redo = [];
    for (const [i, { s, n }] of picked.entries()) {
      run.step(plan[i]);
      const outcome = await asked(session, run, "write", { project, shot: s.id, notes: request.text, rounds: 4, looks: 1, ...ask });
      if (outcome.status === "done") redo.push(s.id);
      else {
        run.skip("kept as it was");
        notes.push(`Shot ${n} could not be redrawn and is as it was.`);
      }
    }
    if (!redo.length) throw new Error("None of the shots could be redrawn. Try saying the change another way.");
  }
  await checkAndFix(run, project);
  const video = await readVideo(dir);
  run.step(step("stills", "Making the storyboard pictures", undefined, redo ? redo.length : video.shots.length));
  const brand = await readBrand(dir);
  const stills = await makeStills(project, dir, video, { signal: run.signal, ...(redo && { redo, keep: previous.stills }) });
  const engine: EngineData = { project, video, brand, stills, at: new Date().toISOString() };
  return {
    name: brand.name,
    board: boardFrom(engine, request.style),
    reply: [redo ? `I redrew ${redo.length === 1 ? "one shot" : `${redo.length} shots`}.` : "I directed the film again at its new length.", `${video.shots.length} shots, ${secondsOf(video)} seconds.`, ...notes].join(" "),
  };
}

/** A film made of things in 3D, changed in any words: only what the change touches is built and staged again. */
async function changeStaged(run: Run, request: PlanRequest, session: Session, ask: Model, previous: EngineData, dir: string): Promise<RunResult> {
  const { project } = previous;
  const pictures = productPictures(request.attachments);
  const adding = pictures.length ? [step("screens", "Adding your pictures", request.ai, pictures.length)] : [];
  run.plan([...adding, step("change", `Changing the film with ${AI_SHORT[request.ai]}`, request.ai), step("stills", "Making the storyboard pictures", undefined, previous.video.shots.length)]);
  if (pictures.length) {
    run.step(adding[0]);
    await addPictures(run, session, ask, project, dir, pictures);
  }
  run.step(step("change", `Changing the film with ${AI_SHORT[request.ai]}`, request.ai));
  const told = await asked<{ ok?: boolean; notes?: string[]; built?: string[] }>(session, run, session.local ? "local" : "cloud", { project, change: request.text, ...(request.restyle && lookFor(request.style) && { look: lookFor(request.style)!.look }), ...ask });
  if (!told.data?.ok) throw new Error(`The film could not be changed. ${told.text?.slice(-400) ?? ""}`);
  await checkAndFix(run, project);
  const video = await readVideo(dir);
  const format = shapeAsked(request.text, request.format);
  if (JSON.stringify(video.formats) !== JSON.stringify(formatsOf(format))) {
    video.formats = formatsOf(format);
    await save(project, "video.json", video);
  }
  // A thing that was built again is new in every shot it stands in, and so is a film in another look or another shape.
  const as = (v: EngineVideo) => JSON.stringify([v.style, v.formats]);
  const same = as(video) === as(previous.video) && !told.data.built?.length;
  const before = new Map(previous.video.shots.map((s) => [s.id, JSON.stringify(s)]));
  const changed = video.shots.filter((s) => before.get(s.id) !== JSON.stringify(s)).map((s) => s.id);
  run.step(step("stills", "Making the storyboard pictures", undefined, same ? changed.length : video.shots.length));
  const stills = await makeStills(project, dir, video, { signal: run.signal, ...(same && changed.length ? { redo: changed, keep: previous.stills } : {}) });
  const engine: EngineData = { project, video, brand: await readBrand(dir), stills, at: new Date().toISOString() };
  // Another look that was asked for in words is the picked one from now on.
  const style = video.style?.look === previous.video.style?.look ? request.style : (styleFor(video.style?.look) ?? request.style);
  return { name: engine.brand.name, board: boardFrom(engine, style), ...(format !== request.format && { format }), reply: [...(told.data.notes ?? ["Done."]), `${video.shots.length} shots, ${secondsOf(video)} seconds.`].map((x) => x.replace(/[.\s]*$/, ".").replace(/^./, (c) => c.toUpperCase())).join(" ") };
}

/* ---------------------------------------------------------------- stories */

/** The shape the words ask for, or the one that was picked. */
function shapeOf(text: string, picked: Format): Format {
  const tall = /\b(9:16|vertical|portrait|reels?|shorts?|tik ?tok)\b/i.test(text);
  const wide = /\b(16:9|horizontal|landscape|widescreen)\b/i.test(text);
  return tall === wide ? picked : tall ? "9:16" : "16:9";
}

/** The same for a product, where a vertical garden, a portrait or a pair of shorts asks for no shape: it takes "vertical pls", "make it 9:16" or "for tiktok". */
export function shapeAsked(text: string, picked: Format): Format {
  const asks = (ratio: string, words: string) =>
    new RegExp(`\\b${ratio}\\b|(?:^|[,.;:!?\\n]\\s*|\\b(?:make (?:it|this)|in|as|but|and|its|it's|be|a|an)\\s+)(?:${words})(?=\\s*(?:$|[,.;:!?\\n]|(?:pls|plz|please|video|vid|film|ad|format|version|mode|one|too|instead)\\b|and\\s+(?:horizontal|vertical|landscape|portrait)))|\\b(?:${words})\\s+(?:pls|plz|please)\\b`, "i").test(text);
  const tall = asks("9\\s*[:x]\\s*16", "vertical|portrait|upright") || /\bfor\s+(?:my\s+)?(?:tik ?tok|(?:insta(?:gram)?\s+)?reels?|(?:youtube|yt)\s+shorts?|(?:insta(?:gram)?\s+)?stories)\b/i.test(text);
  const wide = asks("16\\s*[:x]\\s*9", "horizontal|landscape|widescreen");
  return tall && wide ? "both" : tall ? "9:16" : wide ? "16:9" : picked;
}

/** What a story, or the person's own script, is told from. It has no product, so nothing is asked about one. */
function taleBrief(request: PlanRequest, script: boolean, format: Format): string {
  const likes = request.attachments.filter((a) => a.use === "look").map((a) => a.note.trim()).filter(Boolean);
  return [
    script ? "# Brief: a script to film" : "# Brief: a story",
    "",
    "## What was asked",
    request.text.trim(),
    ...(request.style === "town" && !script && !/\bin this (town|world|village|city|school|kingdom|sect|family|house)\b/i.test(request.text) ? ["Tell it as an \"in this town\" video."] : []),
    "",
    ...(likes.length ? ["## Notes on the look", ...likes.map((l) => `- ${l}`), ""] : []),
    "## Rules",
    script ? "- Film the script as written: its characters, its scenes, every line." : "- Original characters and story only.",
    `- Formats: ${formatsOf(format).join(" and ")}.`,
  ].join("\n");
}

/* ---------------------------------------------------------------- a new film */

/** What the thing is, from the person's own first words, as it stands on a sign: "video for my fitness app, make it cool" is a Fitness App. */
export function kindIn(text: string): string {
  const first = text.trim().split("\n")[0].replace(/[“”"]/g, "");
  const stop = "(?=\\s*(?:[,.!?;:]|$)|\\s+(?:and|that|which|who|with|for|to|so|in|on|at|from|called|named|please|pls)\\b)";
  const found =
    first.match(new RegExp(`\\b(?:my|our)\\s+(?:own\\s+|new\\s+)*([\\p{L}][\\p{L}\\d' -]{1,40}?)${stop}`, "iu"))?.[1] ??
    first.match(new RegExp(`\\b(?:i|we)\\s+(?:sell|make|run|have|own|built|build|made|bake|teach)\\s+(?:an?\\s+|the\\s+)?([\\p{L}][\\p{L}\\d' -]{1,40}?)${stop}`, "iu"))?.[1] ??
    first.match(new RegExp(`\\b(?:for|about)\\s+(?:an?\\s+|the\\s+)?([\\p{L}][\\p{L}\\d' -]{1,40}?)${stop}`, "iu"))?.[1];
  const words = (found ?? "").trim().split(/\s+/).filter(Boolean).slice(-3);
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") || "Your Brand";
}

/** Whether a "name" is only the words the person used for the kind of thing it is, such as "my coffee shop". */
export function onlyAKind(name: string, text: string): boolean {
  const said = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  const typed = text.match(new RegExp(`\\b${said}\\b`, "i"))?.[0];
  return Boolean(typed && typed === typed.toLowerCase() && new RegExp(`\\b(?:my|our|a|an|the|this|new|her|his|their)\\s+(?:(?:new|small|little|tiny|own|local|online|handmade|cool|big|first|family|free|own)\\s+){0,3}${said}\\b`, "i").test(text) && !new RegExp(`(?:called|named|name is|it's|its)\\s+${said}\\b`, "i").test(text));
}

export async function planFilm(run: Run, request: PlanRequest & { palette?: string[] }, origin: string): Promise<RunResult> {
  const bridge = openSession(request.ai, Boolean(run.view.local), run.signal);
  run.watch(bridge.session);
  try {
    const session = bridge.session;
    session.made = await settle(request.ai, request.choice);
    const ask: Model = { url: `${origin}/api/llm/${bridge.token}/v1`, model: session.made.model || request.ai };
    if (request.previous) return await change(run, request, session, ask, request.previous);

    const link = request.attachments.find((a) => a.kind === "link" && a.use === "product" && a.link);
    const pictures = productPictures(request.attachments);
    const look = lookFor(request.style);
    const { ai } = request;
    // What was begun in this chat and stopped goes on where it was.
    const kept = await toResume(request.filmId, request.text);
    if (kept) request = { ...request, text: kept.text };
    // A story, or a script of one's own, goes the same way as a launch film. It has no product, so it is not asked for a name.
    const script = link || pictures.length ? undefined : parseScript(request.text);
    const tale = !link && !pictures.length && Boolean(script || request.style === "town" || tellsStory(request.text, false));
    const format = (tale ? shapeOf : shapeAsked)(request.text, request.format);
    // Every step to come is listed from the start, so the wait has a shape.
    run.plan(planSteps({ ai, change: false, link: Boolean(link), pictures: pictures.length, drawn: false, lookChosen: Boolean(look && !look.drawn), tale, seconds: lengthAsked(request.text) ?? (tale ? 60 : 30) }));
    let site: SiteFacts | null = null;
    const notes: string[] = [];
    if (link) {
      run.step(step("link", "Reading your link"));
      try {
        site = await readSite(link.link!);
      } catch (error) {
        run.skip("could not be read");
        notes.push(`I could not read ${link.name} (${(error as Error).message}), so I used your words.`);
      }
    }

    let name = kept?.name || site?.name?.slice(0, 40) || (tale ? script?.title || workingTitle(request.text) : findName(withoutLinks(request.text)).slice(0, 40));
    let colours: EngineBrand["colours"] | undefined;
    // A film that was stopped before it had its colours is given them now.
    let unnamed = Boolean(kept?.unnamed);
    if (!site && !tale && (!kept || unnamed)) {
      run.step(step("name", "Choosing the name and colours", ai));
      const kit = await nameAndColours(run, session, request, briefFor({ ...request, format }, name, site, { screens: [], things: [] }), pictures[0]);
      unnamed = !kit;
      name = kit?.name || name;
      // "My coffee shop" says what it is, not what it is called.
      const nameless = !name || onlyAKind(name, request.text);
      const askedBefore = request.text.trim().includes("\n");
      if (nameless && !askedBefore) name = "";
      // Asked once. Whoever says "you pick" gets a film that says what the thing is, and can name it whenever they like.
      if (nameless && askedBefore) {
        name ||= kindIn(request.text);
        notes.push(`It has no name yet, so the film says “${name}”. Tell me the name whenever you have it.`);
      }
      colours = kit?.colours;
    }
    if (!name) {
      return { ask: "What is it called? Just type the name. If it has none yet, say so and I will make the film without one." };
    }

    run.step(step("setup", kept ? "Going on from where it stopped" : "Setting up the film"));
    const { id: project, dir } = kept ? { id: kept.project, dir: kept.dir } : await must<{ id: string; dir: string }>("new", { name }, { signal: run.signal });
    await remember(project, dir);

    if (site && !kept) {
      run.step(step("capture", "Capturing your website"));
      try {
        await must("brand", { project, from: link!.link!.startsWith("http") ? link!.link : `https://${link!.link}` }, { signal: run.signal });
      } catch (error) {
        if (run.signal.aborted) throw error;
        run.skip("kept the default look");
        notes.push("Your website could not be photographed, so the film uses its words only.");
      }
    }
    if (colours) {
      const brand = await readBrand(dir);
      await save(project, "brand.json", { ...brand, name, colours });
      // The starter logo is redrawn in the film's colours until a real one is uploaded.
      await writeFile(join(dir, "logo.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="400" height="400"><rect x="3" y="3" width="34" height="34" rx="9" fill="${colours.primary}"/><circle cx="20" cy="20" r="8" fill="${colours.paper}"/></svg>\n`);
    }

    let things: string[] = [];
    if (pictures.length && !kept) {
      run.step(step("screens", "Adding your pictures", ai, pictures.length));
      things = (await addPictures(run, session, ask, project, dir, pictures)).things;
    }

    // The same words give the same brief, so that work already done for it still counts.
    if (!kept?.same || name !== kept.name) await must("brief", { project, text: tale ? taleBrief(request, Boolean(script), format) : briefFor({ ...request, format }, name, site, { screens: await screenNames(dir), things }) }, { signal: run.signal });
    await begun(request.filmId, { project, dir, text: request.text, name, ...(unnamed && { unnamed }) });

    // The AI has every idea in the film: it directs it, builds its things in 3D, and looks at every shot. A local model gets its work
    // a page at a time; the others make the large decisions together, with as few requests as it takes.
    const made = await asked<{ written?: string | null; notes?: string[] }>(session, run, session.local ? "local" : "cloud", { project, ...ask, ...(!session.local && { parallel: 4 }), ...(look && { look: look.look }) });
    if (!made.data?.written) throw new Error(`The film from ${AI_SHORT[ai]} could not be used. ${made.text?.slice(-400) ?? ""}`);

    let video = await readVideo(dir);
    video.formats = formatsOf(format);
    video.music = { ...video.music, design: (video.music as { design?: object })?.design ?? {} } as EngineVideo["music"];
    await save(project, "video.json", video);

    run.step(step("check", "Checking every shot can be read"));
    await makeReady(run, project);
    notes.unshift(...(made.data.notes ?? []).map((x) => x.replace(/[.\s]*$/, ".").replace(/^[a-z]/, (c) => c.toUpperCase())));

    video = await readVideo(dir);
    run.step(step("stills", "Making the storyboard pictures", undefined, video.shots.length));
    // A story is known by its title, which is found with it.
    if (tale && video.title) await save(project, "brand.json", { ...(await readBrand(dir)), name: video.title.slice(0, 40) });
    const brand = await readBrand(dir);
    const stills = await makeStills(project, dir, video, { signal: run.signal });
    const engine: EngineData = { project, video, brand, stills, at: new Date().toISOString() };
    const inStyle = look ? `, in the ${look.name} look` : "";
    await finished(request.filmId);
    return {
      name: brand.name,
      ...(format !== request.format && { format }),
      board: boardFrom(engine, request.style),
      reply: [`Here is ${tale ? `“${brand.name}”` : `a storyboard for ${brand.name}`}: ${video.shots.length} shots, ${secondsOf(video)} seconds${inStyle}.`, ...notes, "Change any line, then render the film."].join(" "),
    };
  } finally {
    // Give the engine a moment to finish its last request before the address closes.
    await sleep(200);
    bridge.close();
  }
}

/* ---------------------------------------------------------------- rendering */

export async function renderFilm(run: Run, request: RenderRequest): Promise<RunResult> {
  const { project } = request.engine;
  const dir = await folderOf(project);
  const formats = formatsOf(request.format);
  const video = { ...request.engine.video, formats };
  const kind = request.draft ? "render-draft" : "render-final";
  const drawing = request.draft ? "Drawing a quick draft" : "Drawing the frames";
  const steps = formats.map((f) => step(kind, formats.length > 1 ? `${drawing}, ${f}` : drawing, undefined, secondsOf(video)));
  run.plan(steps);
  run.step(steps[0]);
  run.detail("Making the music and sound");
  let at = 0;
  await save(project, "brand.json", request.engine.brand);
  await save(project, "video.json", video, request.engine.at);
  const outcome = await command<{ videos?: { out: string; format: string }[]; findings?: Finding[] }>(
    "render",
    { project, format: formats, out: join(dir, "renders", run.view.id.slice(0, 8)), draft: request.draft, workers: 4, repair: true },
    {
      signal: run.signal,
      // The engine draws a film one second at a time and says how many are done.
      onProgress: (line) => {
        if (line === "queued") return run.detail("Waiting for the film before this one");
        const m = line.match(/^(\S+)\s+(\d+)\/(\d+)/);
        if (!m) return run.detail(line.startsWith("repair") ? "Putting right what could not be read" : line);
        const format = Math.max(0, formats.indexOf(m[1]));
        if (format !== at) run.step(steps[(at = format)]);
        const [done, total] = [Number(m[2]), Number(m[3])];
        run.progress((done / total) * 0.95);
        run.detail(done < total ? `${done} of ${total} seconds of film drawn` : "Joining the picture and sound");
      },
    },
  );
  const videos = outcome.data?.videos ?? [];
  if (!videos.length) {
    const errors = (outcome.data?.findings ?? []).filter((f) => f.level === "error").map((f) => `${f.shot ?? f.format}: ${f.problem}`);
    throw new Error(`The film was not rendered. ${errors.slice(0, 5).join("; ") || outcome.text?.slice(-500)}`);
  }
  const files: RenderedFile[] = await Promise.all(
    videos.map(async (v) => ({
      frame: v.format as RenderedFile["frame"],
      extension: "mp4" as const,
      bytes: (await stat(v.out)).size,
      url: await stillUrl(project, dir, v.out),
    })),
  );
  return { files };
}

/** Saves hand edits from the storyboard or brand tab, and redraws what changed. */
export async function editFilm(engine: EngineData, board: Parameters<typeof applyBoard>[1]): Promise<EngineData> {
  const { project } = engine;
  const dir = await folderOf(project);
  const { video, brand } = applyBoard(engine, board);
  await save(project, "brand.json", brand);
  await save(project, "video.json", video, engine.at);
  const sameOrder = video.shots.map((s) => s.id).join() === engine.video.shots.map((s) => s.id).join();
  const brandSame = JSON.stringify(brand) === JSON.stringify(engine.brand) && video.style?.look === engine.video.style?.look;
  const changed = video.shots.filter((s, i) => JSON.stringify(s) !== JSON.stringify(engine.video.shots[i])).map((s) => s.id);
  let stills = engine.stills;
  if (!brandSame || !sameOrder) stills = await makeStills(project, dir, video);
  else if (changed.length) stills = await makeStills(project, dir, video, { redo: changed, keep: engine.stills });
  return { ...engine, video, brand, stills };
}
