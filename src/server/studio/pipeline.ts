import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, join, relative } from "node:path";
import { z } from "zod";
import { findName, withoutLinks } from "@/api/mock/words";
import type { EngineBrand, EngineData, EngineShot, EngineVideo, PlanRequest, RenderedFile, RenderRequest, RunResult } from "@/api/studioTypes";
import type { Attachment, SiteFacts } from "@/api/types";
import { HOUSE_STYLES, styleName } from "@/presets/styles";
import { readSite } from "@/server/readSite";
import { complete, jsonIn, modelName, type Msg } from "./ai";
import { applyBoard, boardFrom, formatsOf, lookFor, secondsOf } from "./convert";
import { command, folderOf, guide, must, remember, type Outcome } from "./engine";
import { sleep } from "./local";
import type { Run } from "./runs";
import { openSession, type Session } from "./sessions";

/** The work behind "Send" and "Render the film", one engine command at a time. */

const AI_LABEL = { qwen: "Qwen", claude: "Claude", chatgpt: "ChatGPT", api: "your API model", "claude-custom": "Claude Code" } as const;

interface Model {
  url: string;
  model: string;
}

/** Runs an engine command that asks a model, and reports the model's own complaint when there is one. */
async function asked<T>(session: Session, run: Run, name: string, input: object): Promise<Outcome<T>> {
  session.failure = undefined;
  try {
    const outcome = await command<T>(name, input, { signal: run.signal, onProgress: (line) => run.detail(line) });
    if (outcome.status === "problems" && session.failure) throw new Error(session.failure);
    return outcome;
  } catch (error) {
    throw session.failure && !run.signal.aborted ? new Error(session.failure) : error;
  }
}

const readVideo = async (dir: string) => JSON.parse(await readFile(join(dir, "video.json"), "utf8")) as EngineVideo;
const readBrand = async (dir: string) => JSON.parse(await readFile(join(dir, "brand.json"), "utf8")) as EngineBrand;

const save = (project: string, file: "video.json" | "brand.json", value: unknown) =>
  must("save", { project, file, text: JSON.stringify(value, null, 2) });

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

async function addScreens(run: Run, session: Session, ask: Model, project: string, dir: string, pictures: string[]) {
  await mkdir(join(dir, "uploads-src"), { recursive: true });
  const have = (await screenNames(dir)).filter((n) => n.startsWith("screen-")).length;
  for (const [i, data] of pictures.entries()) {
    const m = data.match(/^data:image\/(png|jpeg|webp);base64,(.+)$/);
    if (!m) continue;
    const bytes = Buffer.from(m[2], "base64");
    const image = join(dir, "uploads-src", `${randomUUID().slice(0, 8)}.${m[1] === "jpeg" ? "jpg" : m[1]}`);
    await writeFile(image, bytes);
    const name = `screen-${have + i + 1}`;
    run.detail(`Screen ${i + 1} of ${pictures.length}`);
    // A model that can see marks the buttons and panels, so the film can zoom into them.
    try {
      await asked(session, run, "screenshot", { project, image, name, ...ask });
      if ((await screenNames(dir)).includes(name)) continue;
    } catch (error) {
      if (run.signal.aborted) throw error;
    }
    const { w, h } = sizeOf(bytes);
    await must("screenshot", { project, image, name, regions: JSON.stringify([{ name: "screen", x: 0, y: 0, w, h }]), replace: true });
  }
}

/* ---------------------------------------------------------------- the brief */

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const naming = z.object({ name: z.string().max(60), primary: hex, accent: hex, ink: hex, paper: hex });

/** The product's name and a palette for it, chosen by the AI when no website gave them. */
async function nameAndColours(run: Run, request: PlanRequest, brief: string) {
  const messages: Msg[] = [
    {
      role: "system",
      content:
        'You prepare a brand kit for a launch film. Answer with JSON only: {"name": string, "primary": "#RRGGBB", "accent": "#RRGGBB", "ink": "#RRGGBB", "paper": "#RRGGBB"}. name is the product or brand exactly as the person calls it (never invent one; "" if not given). primary is the main brand colour, accent a second one, ink near-black, paper near-white, with strong contrast. Use colours the person names; otherwise choose ones that suit this product. Avoid the violet-to-neon look.',
    },
    { role: "user", content: brief },
  ];
  try {
    const found = naming.parse(jsonIn(await complete(request.ai, messages, { signal: run.signal, quick: true })));
    return { name: found.name.trim().slice(0, 40), colours: { primary: found.primary, accent: found.accent, ink: found.ink, paper: found.paper } };
  } catch (error) {
    if (run.signal.aborted) throw error;
    console.warn("Name and colours:", (error as Error).message);
    run.skip("kept the default colours");
    return null;
  }
}

function briefFor(request: PlanRequest & { palette?: string[] }, name: string, site: SiteFacts | null, screens: string[]) {
  const style = HOUSE_STYLES.find((s) => s.id === request.style);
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
    ...section("The product's screens", screens.length ? [`Real screens of the product are in this project: ${screens.join(", ")}. Show the product with them.`] : []),
    ...section("Looks they like (for style only, not facts)", [...likes.map((l) => `- ${l}`), ...(request.palette?.length ? [`- Colours seen in their references: ${request.palette.slice(0, 5).join(", ")}`] : [])]),
    ...section(`Style asked for: ${styleName(request.style)}`, style ? style.direction.split("\n").slice(1) : []),
    "## Rules",
    "- Use only the facts above. Never invent numbers, customers, quotes or claims.",
    "- Original engine sound only; no existing songs.",
    `- Formats: ${formatsOf(request.format).join(" and ")}.`,
  ].join("\n");
}

/* ---------------------------------------------------------------- hand-drawn styles */

const sees = (shot: EngineShot) =>
  [shot.lines, shot.caption, shot.label, shot.cta, shot.tagline].flat().filter((v): v is string => typeof v === "string" && v.length > 0);

/** Turns a planned film into custom shots, each drawn by the model in the chosen style, with the words kept. */
async function drawShots(run: Run, session: Session, ask: Model, project: string, dir: string, request: PlanRequest, look: { look: string; name: string }) {
  const planned = await readVideo(dir);
  const style = HOUSE_STYLES.find((s) => s.id === request.style);
  const bpm = planned.music?.bpm ?? 120;
  const scenes = planned.shots.map((shot) => {
    const said = sees(shot);
    return {
      id: shot.id,
      beats: shot.beats,
      shows: (said.length ? `The words “${said.join(" / ")}”, drawn in the ${look.name} style.` : `${shot.type} shot in the ${look.name} style.`).slice(0, 240),
      said,
    };
  });
  const direction = [
    `# Direction: ${planned.title ?? "the film"}`,
    "",
    `The whole film is in the ${look.name} style. ${style?.direction.split("\n").slice(1).join(" ") ?? ""}`,
    `Facts and brief are in brief.md. Show only these words, spelled exactly.`,
    "",
    "## Shots",
    "",
    ...scenes.flatMap((s, i) => {
      // *Stars* mark the words to stress; the drawing must not show them.
      const stressed = s.said.flatMap((w) => [...w.matchAll(/\*([^*]+)\*/g)].map((m) => m[1]));
      const plain = s.said.map((w) => `“${w.replaceAll("*", "")}”`).join(", then ");
      return [
        `### ${i + 1}. \`${s.id}\`, ${s.beats} beats (${((s.beats * 60) / bpm).toFixed(1)} s)`,
        "",
        s.said.length ? `On screen: ${plain}.${stressed.length ? ` Give weight to: ${stressed.join(", ")}.` : ""}` : "A picture that carries the story, with no new words.",
        "",
      ];
    }),
  ].join("\n");
  await writeFile(join(dir, "direction.md"), direction);

  const drawn: EngineVideo = {
    ...planned,
    style: { look: look.look },
    shots: scenes.map((s) => ({ id: s.id, type: "custom", beats: s.beats, scene: s.id, shows: s.shows })),
  };
  await save(project, "video.json", drawn);
  const kept: string[] = [];
  for (const [i, shot] of scenes.entries()) {
    run.step(`Drawing shot ${i + 1} of ${scenes.length}`);
    let ok = false;
    try {
      const outcome = await asked<{ ok?: boolean }>(session, run, "write", { project, shot: shot.id, rounds: 4, looks: 1, ...ask });
      ok = outcome.status === "done";
    } catch (error) {
      if (run.signal.aborted) throw error;
      if (session.failure) throw error;
    }
    if (!ok) {
      run.skip("kept as plain type");
      drawn.shots[i] = planned.shots[i];
      await save(project, "video.json", drawn);
      kept.push(shot.id);
    }
  }
  return kept.length;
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
async function revise(run: Run, request: PlanRequest, project: string, dir: string) {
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
      ].join("\n"),
    },
    {
      role: "user",
      content: `## The brief\n${brief}\n\n## Screens\n${(await screenNames(dir)).join(", ") || "none"}\n\n## The video.json now\n${before}\n\n## The change asked for\n${request.text}`,
    },
  ];
  let problems = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    run.detail(attempt > 1 ? `Try ${attempt}: ${problems.slice(0, 120)}` : "");
    const answer = await complete(request.ai, messages, { signal: run.signal });
    try {
      const next = jsonIn(answer) as EngineVideo;
      next.formats = formatsOf(request.format);
      await save(project, "video.json", next);
      const errors = await checkAndFix(run, project);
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
  await save(project, "video.json", previous.video);
  const drawn = previous.video.shots.some((s) => s.type === "custom");
  let redo: string[] | undefined;

  if (drawn) {
    const number = Number(request.text.match(/shot\s*#?\s*(\d{1,2})/i)?.[1]);
    const shot = previous.video.shots[number - 1];
    if (!shot || shot.type !== "custom") {
      return { ask: "Which drawn shot should change? Say its number, for example “shot 2: bigger letters”. Words and lengths of plain shots can be edited in the storyboard." };
    }
    run.step(`Redrawing shot ${number} with ${AI_LABEL[request.ai]}`);
    const outcome = await asked(session, run, "write", { project, shot: shot.id, notes: request.text, rounds: 4, looks: 1, ...ask });
    if (outcome.status !== "done") throw new Error(`Shot ${number} could not be redrawn: ${outcome.text?.slice(0, 400)}`);
    redo = [shot.id];
  } else {
    const pictures = productPictures(request.attachments);
    if (pictures.length) {
      run.step("Adding your pictures");
      await addScreens(run, session, ask, project, dir, pictures);
    }
    run.step(`Changing the storyboard with ${AI_LABEL[request.ai]}`);
    await revise(run, request, project, dir);
  }

  run.step("Making the storyboard pictures");
  const video = await readVideo(dir);
  const brand = await readBrand(dir);
  const stills = redo
    ? await makeStills(project, dir, video, { signal: run.signal, redo, keep: previous.stills })
    : await makeStills(project, dir, video, { signal: run.signal });
  const engine: EngineData = { project, video, brand, stills };
  return {
    name: brand.name,
    board: boardFrom(engine, request.style),
    reply: `Done: ${video.shots.length} shots, ${secondsOf(video)} seconds. Change any line, then render the film.`,
  };
}

/* ---------------------------------------------------------------- a new film */

export async function planFilm(run: Run, request: PlanRequest & { palette?: string[] }, origin: string): Promise<RunResult> {
  const bridge = openSession(request.ai, run.signal);
  try {
    const ask: Model = { url: `${origin}/api/llm/${bridge.token}/v1`, model: await modelName(request.ai) };
    const session = bridge.session;
    if (request.previous) return await change(run, request, session, ask, request.previous);

    const link = request.attachments.find((a) => a.kind === "link" && a.use === "product" && a.link);
    const pictures = productPictures(request.attachments);
    let site: SiteFacts | null = null;
    const notes: string[] = [];
    if (link) {
      run.step("Reading your link");
      try {
        site = await readSite(link.link!);
      } catch (error) {
        run.skip("could not be read");
        notes.push(`I could not read ${link.name} (${(error as Error).message}), so I used your words.`);
      }
    }

    let name = site?.name?.slice(0, 40) || findName(withoutLinks(request.text)).slice(0, 40);
    let colours: EngineBrand["colours"] | undefined;
    if (!site) {
      run.step("Choosing the name and colours");
      const kit = await nameAndColours(run, request, briefFor(request, name, site, []));
      name = kit?.name || name;
      colours = kit?.colours;
    }
    if (!name) {
      return { ask: "What is the product called? Say something like “It is called Nimbus”, then send." };
    }

    run.step("Setting up the film");
    const made = await must<{ id: string; dir: string }>("new", { name }, { signal: run.signal });
    const { id: project, dir } = made;
    await remember(project, dir);

    if (site) {
      run.step("Capturing your website");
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
      await save(project, "brand.json", { ...brand, colours });
      // The starter logo is redrawn in the film's colours until a real one is uploaded.
      await writeFile(join(dir, "logo.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="400" height="400"><rect x="3" y="3" width="34" height="34" rx="9" fill="${colours.primary}"/><circle cx="20" cy="20" r="8" fill="${colours.paper}"/></svg>\n`);
    }

    if (pictures.length) {
      run.step("Adding your screenshots");
      await addScreens(run, session, ask, project, dir, pictures);
    }

    const look = lookFor(request.style);
    await must("brief", { project, text: briefFor(request, name, site, await screenNames(dir)) }, { signal: run.signal });

    run.step(`Planning the shots with ${AI_LABEL[request.ai]}`);
    // A small local model is led through the film in stages; larger ones plan it in one go.
    const guided = request.ai === "qwen";
    const planned = await asked<{ written?: string | null; rounds?: { problems: string[] }[] }>(session, run, "plan", {
      project,
      ...ask,
      ...(guided && { guided: true }),
      ...(guided && look && !look.drawn && { look: look.look }),
    });
    if (!planned.data?.written) {
      const problems = planned.data?.rounds?.at(-1)?.problems.join("; ").slice(0, 500) ?? planned.text?.slice(-500) ?? "";
      throw new Error(`The plan from ${AI_LABEL[request.ai]} could not be used. ${problems}`);
    }

    let video = await readVideo(dir);
    video.formats = formatsOf(request.format);
    video.music = { ...video.music, design: (video.music as { design?: object })?.design ?? {} } as EngineVideo["music"];
    if (look && !look.drawn) video.style = { ...video.style, look: look.look };
    await save(project, "video.json", video);

    if (look?.drawn) {
      const plain = await drawShots(run, session, ask, project, dir, request, look);
      if (plain) notes.push(`${plain} shot${plain > 1 ? "s" : ""} could not be drawn and stayed as plain type.`);
    }

    run.step("Checking for problems");
    let errors = await checkAndFix(run, project);
    if (errors.length && !look?.drawn) {
      run.detail("Asking for a correction");
      await revise(run, { ...request, text: `Fix these problems found by the checker:\n${errors.join("\n")}` }, project, dir);
      errors = await checkAndFix(run, project);
    }
    if (errors.length) notes.push(`The checker still finds: ${errors.slice(0, 3).join("; ")}. Edit those shots before rendering.`);

    run.step("Making the storyboard pictures");
    video = await readVideo(dir);
    const brand = await readBrand(dir);
    const stills = await makeStills(project, dir, video, { signal: run.signal });
    const engine: EngineData = { project, video, brand, stills };
    const inStyle = look ? `, in the ${look.name} look` : "";
    return {
      name: brand.name,
      board: boardFrom(engine, request.style),
      reply: [`Here is a storyboard for ${brand.name}: ${video.shots.length} shots, ${secondsOf(video)} seconds${inStyle}.`, ...notes, "Change any line, then render the film."].join(" "),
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
  run.step(request.draft ? "Rendering a quick draft" : "Rendering");
  const video = { ...request.engine.video, formats };
  await save(project, "brand.json", request.engine.brand);
  await save(project, "video.json", video);
  const outcome = await command<{ videos?: { out: string; format: string }[]; findings?: Finding[] }>(
    "render",
    { project, format: formats, out: join(dir, "renders", run.view.id.slice(0, 8)), draft: request.draft, workers: 2 },
    {
      signal: run.signal,
      onProgress: (line) => {
        const m = line.match(/^(\S+)\s+(\d+)\/(\d+)/);
        if (!m) return run.detail(line);
        const at = Math.max(0, formats.indexOf(m[1]));
        run.percent(((at + Number(m[2]) / Number(m[3])) / formats.length) * 100);
        run.detail(formats.length > 1 ? `Drawing ${m[1]}` : "");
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
  await save(project, "video.json", video);
  const sameOrder = video.shots.map((s) => s.id).join() === engine.video.shots.map((s) => s.id).join();
  const brandSame = JSON.stringify(brand) === JSON.stringify(engine.brand) && video.style?.look === engine.video.style?.look;
  const changed = video.shots.filter((s, i) => JSON.stringify(s) !== JSON.stringify(engine.video.shots[i])).map((s) => s.id);
  let stills = engine.stills;
  if (!brandSame || !sameOrder) stills = await makeStills(project, dir, video);
  else if (changed.length) stills = await makeStills(project, dir, video, { redo: changed, keep: engine.stills });
  return { project, video, brand, stills };
}
