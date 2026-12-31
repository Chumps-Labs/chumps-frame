"use client";

import { create } from "zustand";
import { loadAssets } from "@/film/assets";
import { filmSeconds } from "@/film/timing";
import type { Frame, Storyboard } from "@/film/types";
import { styleName, type Format, type StyleId } from "@/presets/styles";
import { fillBlanks } from "@/api/blanks";
import { findFile, keepFile } from "@/api/fileStore";
import {
  checkStoryboard,
  copyFilm,
  createFilm,
  createProject,
  deleteFilm,
  deleteProject,
  listFilms,
  listProjects,
  loadFilm,
  planStoryboard,
  readLink,
  reviseStoryboard,
  saveFilm,
  saveProject,
} from "@/api/mgsApiClient";
import { findLinks } from "@/api/mock/words";
import { clock } from "@/api/progress";
import { editFilm, filmsInWork, readRun, runOfFilm, startRun, stopRun, studioStatus, takeRun, uploadLogo } from "@/api/studioClient";
import { isKeyAi, KEY_AIS, type AiId, type AiProvider, type EngineAi, type EngineData, type FilmInWork, type ModelChoice, type RunStep, type RunView, type StudioStatus } from "@/api/studioTypes";
import {
  newId,
  PlainError,
  type Attachment,
  type FileInfo,
  type Film,
  type FilmChange,
  type Message,
  type MessageBody,
  type Project,
  type ProjectChange,
  type SiteFacts,
  type Step,
  type Use,
  type Version,
} from "@/api/types";
import { usePreferences } from "@/ui/preferences";
import { tap } from "@/ui/sound";
import { isImage, isVideo, readColours, readFrames, readImage, shrinkPicture } from "@/api/videoFrames";

export type Tab = "Preview" | "Storyboard" | "Brand";

export interface DraftAttachment extends Attachment {
  state: "reading" | "ready" | "failed";
  problem?: string;
}

interface Draft {
  text: string;
  style: StyleId;
  format: Format;
  ai: AiId | "";
  attachments: DraftAttachment[];
  /** Where a new film will belong. */
  project?: string;
}

interface Work {
  kind: "plan" | "render";
  label: string;
  percent: number | null;
  /** Rough seconds left, for engine runs. */
  left?: number | null;
}

/** An engine run being followed: the message that shows it, its latest report and when that arrived. */
export interface LiveRun {
  messageId: string;
  view: RunView;
  at: number;
}

interface Studio {
  films: Film[];
  projects: Project[];
  filmsState: "loading" | "ready" | "failed";
  film: Film | null;
  opening: "no" | "yes" | "missing" | "failed";
  messages: Message[];
  versions: Version[];
  attachments: Attachment[];
  draft: Draft;
  /** Why the last file or link was turned away. */
  notice: string;
  work: Work | null;
  /** Whether the engine is up and which AIs are ready. */
  studio: StudioStatus | null;
  live: LiveRun | null;
  /** Films that are being made, or were finished while another one was open. */
  inWork: FilmInWork[];
  /** Hand edits are on their way into the engine. */
  syncing: boolean;
  unsaved: boolean;
  panel: { open: boolean; tab: Tab; versionId: string | null };
  /** Object URLs of finished files, by version and frame. */
  files: Record<string, string>;

  start: () => void;
  /** Name, place in the list, project: whatever is changed about a film without opening it. */
  tidy: (id: string, change: Pick<FilmChange, "name" | "pinned" | "archived" | "project">) => void;
  /** Resolves to the id of the copy, or to nothing if it could not be made. */
  duplicate: (id: string) => Promise<string | null>;
  /** Resolves to true once it is gone. */
  remove: (id: string) => Promise<boolean>;
  addProject: (name: string, first?: string) => Project;
  changeProject: (id: string, change: ProjectChange) => void;
  removeProject: (id: string) => Promise<boolean>;
  refreshStudio: (fresh?: boolean) => void;
  /** The model for one AI, for every film sent from this browser from now on. */
  pick: (ai: EngineAi, choice: ModelChoice) => void;
  setLogo: (data: string) => Promise<void>;
  setDraft: (next: Partial<Draft>) => void;
  addFiles: (files: File[]) => void;
  addLink: (link: string) => void;
  changeAttachment: (id: string, next: { use?: Use; note?: string }) => void;
  removeAttachment: (id: string) => void;
  removePicture: (id: string, pictureId: string) => void;
  open: (id: string) => Promise<void>;
  clear: () => void;
  send: () => void;
  /** Go back to just before a prompt. It lands in the composer again, with its attachments. */
  rewind: (messageId: string) => void;
  /** Send a prompt again in other words. Everything after it is replaced. */
  resend: (messageId: string, text: string) => void;
  /** Carry on from a prompt and its answer in a film of its own. This one stays as it is. */
  fork: (messageId: string) => Promise<void>;
  stop: () => void;
  retry: (kind: "plan" | "render") => void;
  /** `true` renders a quick draft without motion blur; engine films only. */
  render: (draft?: unknown) => void;
  edit: (change: (board: Storyboard) => Storyboard) => void;
  restore: (versionId: string) => void;
  setPanel: (next: Partial<Studio["panel"]>) => void;
}

export const framesOf = (format: Format): Frame[] => (format === "both" ? ["16:9", "9:16"] : [format]);
export const fileKey = (versionId: string, frame: Frame) => `${versionId}:${frame}`;

/** Without a choice, the free local model if it is on, then a signed-in plan, then an API key. */
const ORDER: EngineAi[] = ["qwen", "chatgpt", "claude", "antigravity", "opencode", ...KEY_AIS];

/** The film an AI on this computer is making, unless it is the open one. There is room for one at a time. */
export const madeHere = (inWork: FilmInWork[], open?: string) => inWork.find((w) => w.local && w.state === "running" && w.filmId !== open);

const PICKS = "chumps-frame-picks";
type Picks = Partial<Record<EngineAi, ModelChoice & { name: string }>>;
const readPicks = (): Picks => {
  try {
    return (JSON.parse(window.localStorage.getItem(PICKS) ?? "{}") as Picks | null) ?? {};
  } catch {
    return {};
  }
};
/** The AIs as this browser sees them: each with the model picked here, or a word that it is no longer offered. */
function asPicked(studio: StudioStatus): StudioStatus {
  const picks = readPicks();
  const providers = studio.providers.map((p): AiProvider => {
    const pick = picks[p.id];
    if (!pick?.model || (p.id === "qwen" && !p.models.some((m) => m.id === pick.model))) return p;
    const model = p.models.find((m) => m.id === pick.model);
    if (!model && p.models.length && !isKeyAi(p.id)) return { ...p, gone: pick.name };
    return { ...p, model: pick.model, effort: pick.effort, picked: true, gone: undefined, local: p.id === "qwen" || p.id === "api" ? p.local : Boolean(model?.local) };
  });
  return { ...studio, providers };
}

export function chosenAi(draft: AiId | "", studio: StudioStatus | null): AiId | "" {
  if (draft) return draft;
  return ORDER.find((id) => studio?.providers.some((p) => p.id === id && p.ready)) ?? "";
}

/** The page is being closed or loaded again. */
let leaving = false;
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => (leaving = true));
  window.addEventListener("pageshow", () => (leaving = false));
}

const FORK = / \(fork(?: \d+)?\)$/;

/** An older version may not say when it was made. It has to, once one goes back to it: what it shows may have been built anew under the same names since then. */
const dated = (version: Version): Version => {
  const { engine } = version.board;
  return engine && !engine.at ? { ...version, board: { ...version.board, engine: { ...engine, at: version.at } } } : version;
};

/** The style and shape of a film that goes back to an earlier point: those of the version it has then, or of the message that asked for it. */
function asItWas(versions: Version[], messages: Message[]): Partial<Pick<Film, "style" | "format">> {
  const board = versions.at(-1)?.board;
  const formats = board?.engine?.video.formats;
  const asked = messages.findLast((m) => m.body.type === "you")?.body;
  const { style, format } = asked?.type === "you" ? asked : {};
  return { ...((board?.style ?? style) && { style: board?.style ?? style }), ...(formats?.length ? { format: formats.length > 1 ? "both" : (formats[0] as Format) } : format && { format }) };
}

const isWide = () => window.matchMedia("(min-width: 1024px)").matches;

let lastStamp = 0;
/** Always later than the one before, so the thread keeps its order. */
function stamp(): string {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return new Date(lastStamp).toISOString();
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException("Stopped", "AbortError"));
    const stop = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Stopped", "AbortError"));
    };
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });

/** A step stays up long enough to be read. */
async function atLeast<T>(ms: number, signal: AbortSignal, act: Promise<T>): Promise<T> {
  const [result] = await Promise.all([act, pause(ms, signal)]);
  return result;
}

/** The AI that a film was last sent to; not known for films from before this was kept. */
const sentTo = (messages: Message[]): AiId | undefined => messages.flatMap((m) => (m.body.type === "you" && m.body.ai && m.body.ai !== "demo" ? [m.body.ai] : [])).at(-1);
const emptyDraft = (style: StyleId, format: Format, ai: AiId | "", project?: string): Draft => ({ text: "", style, format, ai, attachments: [], project });

/** What a new film is told about the project it belongs to. */
const aboutOf = (project: Project | undefined) => (project ? `Project: ${project.name}${project.notes.trim() ? `\n${project.notes.trim()}` : ""}` : undefined);

/** What the thread keeps of a run: its steps, and how long the finished ones took. */
const recorded = (steps: RunStep[]): Step[] =>
  steps.map((s) => ({ state: s.state, label: s.state === "done" && (s.seconds ?? 0) >= 5 ? `${s.label} · ${clock(s.seconds!)}` : s.label }));

/** Asks about a run until it finishes. A few failed asks are forgiven: the work carries on in the server. */
async function follow(id: string, signal: AbortSignal, seen: (view: RunView) => void): Promise<RunView> {
  let misses = 0;
  for (;;) {
    await pause(1200, signal);
    try {
      const view = await readRun(id);
      // Another film may have been opened while this was asked.
      if (signal.aborted) throw new DOMException("Stopped", "AbortError");
      misses = 0;
      seen(view);
      if (view.state !== "running") return view;
    } catch (error) {
      if (signal.aborted || ++misses > 8) throw error;
    }
  }
}

const plainAttachment = ({ id, kind, use, name, link, note, pictures }: DraftAttachment): Attachment => ({
  id,
  kind,
  use,
  name,
  link,
  note,
  pictures,
});

const reasonOf = (error: unknown, fallback: string) => (error instanceof PlainError ? error.message : fallback);

let running: AbortController | null = null;
/** Why a page stops following: the person went to look at another film, and this one goes on being made. */
const LEFT = "left";
let editTimer = 0;
/** One fork at a time, however often the button is pressed. */
let forking = false;
const readers = new Map<string, AbortController>();
/** Links that did not open. They are left out until someone presses Retry. */
const deadLinks = new Set<string>();

export const useStudio = create<Studio>()((set, get) => {
  /* Saving: one request at a time, in order. A failed one waits and goes again. */
  const queue: (() => Promise<unknown>)[] = [];
  let flushing = false;
  let flushed: Promise<void> = Promise.resolve();
  let retryTimer = 0;
  let wait = 4000;
  /** Sends what waits. Whoever asks while it is being sent waits for the same end. */
  const flush = (): Promise<void> => (flushing ? flushed : (flushed = sendAll()));
  const sendAll = async () => {
    flushing = true;
    window.clearTimeout(retryTimer);
    while (queue.length) {
      try {
        await queue[0]();
        queue.shift();
        wait = 4000;
        if (get().unsaved) set({ unsaved: false });
      } catch (error) {
        // A change the server refuses would block every later one for ever, so it is let go.
        if ((error as { status?: number }).status === 400) {
          queue.shift();
          console.error("A change could not be saved:", error);
          set({ notice: "Part of this chat could not be saved. The film itself is kept by the engine." });
          continue;
        }
        set({ unsaved: true });
        retryTimer = window.setTimeout(() => void flush(), wait);
        wait = Math.min(60_000, wait * 2);
        break;
      }
    }
    flushing = false;
  };
  const save = (job: () => Promise<unknown>) => {
    queue.push(job);
    // While the server is failing, new changes wait for the next retry.
    if (!get().unsaved) void flush();
  };
  const keep = (change: FilmChange) => {
    const film = get().film;
    if (film) save(() => saveFilm(film.id, change));
  };

  /** Hand edits are saved half a second after the last keystroke. */
  const saveEdit = () => {
    if (!editTimer) return;
    window.clearTimeout(editTimer);
    editTimer = 0;
    const latest = get().versions.at(-1);
    if (latest) keep({ versions: [latest] });
  };

  const say = (...bodies: MessageBody[]): Message[] => {
    const added = bodies.map((body) => ({ id: newId(), at: stamp(), body }));
    set((s) => ({ messages: [...s.messages, ...added] }));
    return added;
  };
  const touch = (next: Partial<Film>) => {
    const film = get().film;
    if (!film) return;
    const changed = { ...film, ...next, updatedAt: new Date().toISOString() };
    set((s) => ({ film: changed, films: [changed, ...s.films.filter((f) => f.id !== film.id)] }));
  };

  /** Take out a prompt and everything that came of it. Returns what it said. */
  const cutBack = (messageId: string) => {
    const { messages, versions, attachments, panel } = get();
    const at = messages.findIndex((m) => m.id === messageId);
    const prompt = messages[at];
    if (prompt?.body.type !== "you") return null;
    const gone = messages.slice(at);
    const used = new Set(gone.flatMap((m) => (m.body.type === "you" ? m.body.attachmentIds : [])));
    let kept = versions.filter((v) => v.at < prompt.at);
    const back = kept.length < versions.length ? kept.at(-1) : undefined;
    if (back) kept = [...kept.slice(0, -1), dated(back)];
    if (kept.length === versions.length) saveEdit();
    else {
      // The hand edits that were waiting belong to a version that goes.
      window.clearTimeout(editTimer);
      window.clearTimeout(syncTimer);
      editTimer = syncTimer = 0;
    }
    set({
      messages: messages.slice(0, at),
      versions: kept,
      attachments: attachments.filter((a) => !used.has(a.id)),
      notice: "",
      panel: { ...panel, versionId: null, open: panel.open && kept.length > 0 },
    });
    const left = new Set(kept.map((v) => v.id));
    const was = asItWas(kept, messages.slice(0, at));
    keep({ ...was, remove: { messages: gone.map((m) => m.id), versions: versions.filter((v) => !left.has(v.id)).map((v) => v.id), attachments: [...used] }, ...(back && { versions: kept.slice(-1) }) });
    touch(was);
    const { text, style, format } = prompt.body;
    const files = attachments.filter((a) => used.has(a.id) && prompt.body.type === "you" && prompt.body.attachmentIds.includes(a.id));
    return { text, style, format, attachments: files.map((a): DraftAttachment => ({ ...a, state: "ready" })) };
  };

  /** Why a prompt can't go out now, in words for the person, or nothing. */
  const blocked = (): string => {
    const { draft, studio } = get();
    const ai = chosenAi(draft.ai, studio);
    if (ai === "demo") return "";
    if (!studio?.engine) return "Chumps Motion is not running. Start it with npm run local, or pick Demo under AI.";
    if (!ai) return "No AI is ready yet. Open the AI button to see what each one needs, or pick Demo.";
    const provider: AiProvider | undefined = studio.providers.find((p) => p.id === ai);
    if (provider && !provider.ready) return `${provider.name}: ${provider.note}`;
    if (provider?.gone) return `${provider.name} does not offer ${provider.gone} any more. Pick another model in the menu beside Send.`;
    return taken();
  };
  const refuse = (problem: string) => {
    set({ notice: problem });
    get().refreshStudio(true);
  };

  /** A progress message whose lines tick one by one. */
  const progress = (labels: string[]) => {
    let steps: Step[] = labels.map((label) => ({ label, state: "waiting" }));
    const [message] = say({ type: "progress", steps });
    const show = () =>
      set((s) => ({
        messages: s.messages.map((m) => (m.id === message.id ? { ...m, body: { type: "progress", steps } } : m)),
      }));
    return {
      id: message.id,
      mark(at: number, state: Step["state"]) {
        steps = steps.map((step, i) => (i === at ? { ...step, state } : step));
        if (state === "working") set((s) => ({ work: s.work && { ...s.work, label: steps[at].label } }));
        show();
      },
      drop: () => set((s) => ({ messages: s.messages.filter((m) => m.id !== message.id) })),
      /** Engine runs report all their steps at once. */
      set(next: Step[]) {
        steps = next.slice(-60).map((s) => ({ ...s, label: s.label.slice(0, 120) }));
        show();
      },
      message: (): Message => ({ ...message, body: { type: "progress", steps } }),
    };
  };

  /** Follows one engine run, showing its steps in the thread. The Stop button stops it; leaving the film does not. */
  const engineRun = async (started: RunView, signal: AbortSignal, lines: ReturnType<typeof progress>): Promise<RunView> => {
    const stop = () => {
      if (signal.reason !== LEFT) void stopRun(started.id).catch(() => {});
    };
    if (signal.aborted) stop();
    signal.addEventListener("abort", stop);
    const show = (view: RunView) => {
      lines.set(recorded(view.steps));
      const now = view.steps.findLast((s) => s.state === "working")?.label;
      set((s) => ({
        live: { messageId: lines.id, view, at: Date.now() },
        work: s.work && { ...s.work, label: now ?? s.work.label, percent: view.percent, left: view.left },
      }));
    };
    try {
      show(started);
      watchWork();
      const view = started.state === "running" ? await follow(started.id, signal, show) : started;
      if (view.state === "stopped") throw new DOMException("Stopped", "AbortError");
      if (view.state === "failed") throw new PlainError(view.error ?? "The engine run failed.");
      return view;
    } finally {
      signal.removeEventListener("abort", stop);
      set((s) => (s.live?.messageId === lines.id ? { live: null } : {}));
    }
  };

  /* Hand edits to engine films go into the engine a moment after the last keystroke, and their pictures are redrawn. */
  let syncTimer = 0;
  let syncTurn = 0;
  let syncRunning: Promise<void> = Promise.resolve();
  const syncNow = () => {
    window.clearTimeout(syncTimer);
    syncTimer = 0;
    const latest = get().versions.at(-1);
    const engine = latest?.board.engine;
    if (!latest || !engine) return syncRunning;
    const turn = ++syncTurn;
    set({ syncing: true });
    syncRunning = syncRunning.then(async () => {
      try {
        const next = await editFilm(get().versions.find((v) => v.id === latest.id)?.board.engine ?? engine, latest.board);
        applyEngine(latest.id, next);
      } catch (error) {
        set({ notice: reasonOf(error, "That edit could not be saved to the engine.") });
      } finally {
        if (turn === syncTurn) set({ syncing: false });
      }
    });
    return syncRunning;
  };
  const scheduleSync = () => {
    window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(() => void syncNow(), 900);
  };
  /** Keeps whatever is being typed, and takes the engine's new files and pictures. */
  const applyEngine = (versionId: string, engine: EngineData) => {
    const version = get().versions.find((v) => v.id === versionId);
    if (!version) return;
    const next = { ...version, board: { ...version.board, engine } };
    set((s) => ({ versions: s.versions.map((v) => (v.id === versionId ? next : v)) }));
    keep({ versions: [next] });
  };

  /** The planner names the film. A fork stays marked as one. */
  const rename = (name: string) => {
    const mark = get().film?.name.match(FORK)?.[0] ?? "";
    touch({ name: name + mark });
    keep({ name: name + mark });
  };

  /** A format asked for in words changes the film and the control in the composer. */
  const applyFormat = (format: Format) => {
    touch({ format });
    set((s) => ({ draft: { ...s.draft, format } }));
    keep({ format });
  };

  const addVersion = (board: Storyboard, why: string): Version => {
    const version: Version = {
      id: newId(),
      number: (get().versions.at(-1)?.number ?? 0) + 1,
      at: stamp(),
      why,
      rendered: false,
      board,
    };
    set((s) => ({ versions: [...s.versions, version], panel: { ...s.panel, versionId: null } }));
    return version;
  };

  /** Asks now and then which films are being made, for as long as any is. */
  let workTimer = 0;
  const watchWork = () => {
    window.clearTimeout(workTimer);
    const ask = async () => {
      const films = await filmsInWork().catch(() => get().inWork);
      set({ inWork: films });
      if (films.some((f) => f.state === "running")) workTimer = window.setTimeout(ask, 4000);
    };
    workTimer = window.setTimeout(ask, 300);
  };

  /** What a run came to, saved in the film it belongs to. Only then is it off the server's hands. */
  const settled = (id: string) => {
    save(() => takeRun(id));
    set((s) => ({ inWork: s.inWork.filter((f) => f.filmId !== s.film?.id) }));
  };
  const planned = (view: RunView, why: string, lines: ReturnType<typeof progress>) => {
    const film = get().film!;
    const first = !get().versions.at(-1)?.board.engine;
    const result = view.result ?? {};
    if (result.ask || !result.board) {
      lines.drop();
      keep({ messages: say({ type: "say", text: result.ask ?? "The engine sent no storyboard. Try again." }) });
      return settled(view.id);
    }
    if (result.format && result.format !== film.format) applyFormat(result.format);
    if (first && result.name) rename(result.name);
    const version = addVersion(result.board, (first ? "First storyboard" : why.trim() || "New pictures").slice(0, 200));
    const told = say({ type: "say", text: (result.reply ?? "Here is the storyboard.").slice(0, 4000) }, { type: "storyboard", versionId: version.id });
    tap("done");
    keep({ messages: [lines.message(), ...told], versions: [version] });
    touch({});
    settled(view.id);
    if (isWide()) set({ panel: { open: true, tab: "Preview", versionId: null } });
  };
  const rendered = (view: RunView, versionId: string, lines: ReturnType<typeof progress>) => {
    const files: FileInfo[] = view.result?.files ?? [];
    const current = get().versions.find((v) => v.id === versionId)!;
    const done = { ...current, rendered: true };
    set((s) => ({
      versions: s.versions.map((v) => (v.id === versionId ? done : v)),
      files: { ...s.files, ...Object.fromEntries(files.map((f) => [fileKey(versionId, f.frame), f.url!])) },
    }));
    const told = say({ type: "film", versionId, files });
    tap("done");
    keep({ messages: [lines.message(), ...told], versions: [done] });
    touch({});
    settled(view.id);
    if (isWide()) set({ panel: { open: true, tab: "Preview", versionId: null } });
  };
  /** When a film last went on by itself after the app had broken off. */
  const resumed = new Map<string, number>();
  /** Waits until the app answers again, for a minute at most. */
  const backAgain = async () => {
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => window.setTimeout(r, 2000));
      if (await fetch("/api/health").then((r) => r.ok, () => false)) return true;
    }
    return false;
  };
  const ended = (error: unknown, signal: AbortSignal, kind: "plan" | "render", lines: ReturnType<typeof progress>, run: string) => {
    // The browser drops its requests when the page is left; the film goes on all the same.
    if (leaving) return;
    if (signal.aborted) {
      lines.drop();
      // A new film keeps what the AI has made of it; one that is being changed stays as it was.
      const kept = get().versions.length ? "Stopped. Nothing changed." : "Stopped. What was made so far is kept: send “continue” to go on from here.";
      keep({ messages: say({ type: "say", text: kind === "plan" ? kept : "Stopped. The storyboard is still here, so you can render again." }) });
      return;
    }
    const reason = reasonOf(error, kind === "plan" ? "Planning stopped unexpectedly." : "Rendering stopped unexpectedly.").slice(0, 1000);
    // The app itself broke off and started again. Everything made so far is on disk, so it goes on without being asked, once.
    const film = get().film?.id;
    if (film && /^The app (restarted while|is not answering)/.test(reason) && Date.now() - (resumed.get(film) ?? 0) > 10 * 60_000) {
      resumed.set(film, Date.now());
      keep({ messages: say({ type: "say", text: "The app had to start again. Going on from where it stopped." }) });
      if (run) settled(run);
      void backAgain().then((there) => {
        if (there && get().film?.id === film && !get().work) get().retry(kind);
      });
      return;
    }
    const told = say({ type: "failed", text: reason, retry: kind });
    keep({ messages: [lines.message(), ...told] });
    if (run) settled(run);
  };

  /** Goes on with what the engine is making for the open film, or takes what it made while another one was open. */
  const goOn = async (film: Film) => {
    const found = await runOfFilm(film.id).catch(() => null);
    if (!found || get().film?.id !== film.id || get().work) return;
    const controller = new AbortController();
    running = controller;
    const { signal } = controller;
    set({ work: { kind: found.kind, label: "Starting", percent: found.percent } });
    const lines = progress(["Starting"]);
    const version = get().versions.at(-1);
    try {
      const view = await engineRun(found, signal, lines);
      const last = get().messages.findLast((m) => m.body.type === "you")?.body;
      if (found.kind === "plan") planned(view, last?.type === "you" ? last.text : "", lines);
      else if (version) rendered(view, version.id, lines);
    } catch (error) {
      if (get().film?.id !== film.id) return;
      ended(error, signal, found.kind, lines, found.id);
    } finally {
      if (running === controller) {
        running = null;
        set({ work: null });
      }
    }
  };

  /** Leaving a film saves its last edit. What the engine makes for it goes on. */
  const leave = () => {
    running?.abort(LEFT);
    running = null;
    saveEdit();
    if (syncTimer) void syncNow();
  };

  /** Planning and changes made by the engine, with the AI the person chose. */
  const livePlan = async (latest: string, sent: Attachment[], ai: EngineAi) => {
    const controller = new AbortController();
    running = controller;
    const { signal } = controller;
    const film = get().film!;
    const before = get().versions.at(-1);
    const previous = before?.board.engine;
    // Until there is an engine film, every message so far is part of the brief.
    const said = get().messages.flatMap((m) => (m.body.type === "you" ? [m.body.text] : []));
    // A template sent with its blanks still in it is asked about first, before anything is made.
    const filled = previous ? { text: latest } : fillBlanks(said);
    if ("ask" in filled) {
      running = null;
      keep({ messages: say({ type: "say", text: filled.ask }) });
      return;
    }
    const { text } = filled;
    // A new film starts with what its project knows: its pictures of the product, and its notes.
    const project = previous ? undefined : get().projects.find((p) => p.id === film.project);
    const own = previous ? sent : get().attachments;
    const attachments: Attachment[] = project?.pictures.length ? [{ id: project.id, kind: "images", use: "product", name: project.name, note: "", pictures: project.pictures }, ...own] : own;
    set({ work: { kind: "plan", label: "Starting", percent: null } });
    const lines = progress(["Starting"]);
    let run = "";
    try {
      if (previous) await syncNow();
      const palette = await readColours(attachments.filter((a) => a.use === "look").flatMap((a) => a.pictures));
      const provider = get().studio?.providers.find((p) => p.id === ai);
      const started = await startRun({
        kind: "plan",
        filmId: film.id,
        ai,
        // What nobody picked is the app's own suggestion, and may change if it is not to be had.
        choice: provider?.picked ? { model: provider.model, effort: provider.effort } : undefined,
        text: text.slice(0, 20_000),
        style: film.style,
        format: film.format,
        attachments,
        palette,
        about: aboutOf(project),
        previous: previous && get().versions.at(-1)?.board.engine,
        ...(previous && before!.board.style !== film.style && { restyle: true }),
      });
      run = started.id;
      planned(await engineRun(started, signal, lines), text, lines);
    } catch (error) {
      if (get().film?.id !== film.id) return;
      ended(error, signal, "plan", lines, run);
    } finally {
      if (running === controller) {
        running = null;
        set({ work: null });
      }
    }
  };

  /** Why the AI picked cannot begin now: it runs on this computer and is making another film. */
  const taken = (): string => {
    const { draft, studio, inWork, film, films } = get();
    const ai = studio?.providers.find((p) => p.id === chosenAi(draft.ai, studio));
    const other = ai?.local ? madeHere(inWork, film?.id) : undefined;
    return other ? `${ai!.name} is making “${films.find((f) => f.id === other.filmId)?.name ?? "another film"}” and makes one film at a time. Wait for it, or pick an AI plan for this one.` : "";
  };

  const plan = async (latest: string, sent: Attachment[]) => {
    const ai = chosenAi(get().draft.ai, get().studio);
    if (ai && ai !== "demo") return livePlan(latest, sent, ai);
    if (get().versions.at(-1)?.board.engine) {
      keep({ messages: say({ type: "say", text: "Chumps Motion made this film, so the Demo can't change it. Pick an AI, then send again." }) });
      return;
    }
    const controller = new AbortController();
    running = controller;
    const { signal } = controller;
    const filmId = get().film?.id;
    const before = get().versions.at(-1);
    // Until there is a storyboard, every message so far is part of the brief.
    const text = before ? latest : get().messages.flatMap((m) => (m.body.type === "you" ? [m.body.text] : [])).join("\n");
    const added = before ? sent : get().attachments;
    const link = added.find((a) => a.kind === "link" && a.use === "product" && !deadLinks.has(a.id));
    const labels = [
      ...(link ? ["Reading your link"] : []),
      before ? "Changing the storyboard" : "Planning the shots",
      "Checking for problems",
    ];
    set({ work: { kind: "plan", label: labels[0], percent: null } });
    const lines = progress(labels);
    let at = 0;
    const extra: MessageBody[] = [];
    try {
      let site: SiteFacts | undefined;
      let attachments = added;
      if (link) {
        lines.mark(at, "working");
        try {
          site = await atLeast(500, signal, readLink(link.link ?? link.name, signal));
          const picture = site.picture ? [await shrinkPicture(site.picture)] : [];
          attachments = added.map((a) => (a.id === link.id ? { ...a, name: site?.host ?? a.name, pictures: picture } : a));
          set((s) => ({ attachments: s.attachments.map((a) => attachments.find((b) => b.id === a.id) ?? a) }));
          keep({ attachments: attachments.filter((a) => a.id === link.id) });
          lines.mark(at, "done");
        } catch (error) {
          if (signal.aborted) throw error;
          deadLinks.add(link.id);
          lines.mark(at, "failed");
          const reason = reasonOf(error, "That link could not be read.");
          const other = text.trim().split(/\s+/).length > 3 || added.some((a) => a.pictures.length);
          if (!other) throw new PlainError(`${reason} You can also describe the product, or upload screenshots.`);
          extra.push({ type: "say", text: `${reason} I used your words instead.` });
        }
        at++;
      }

      lines.mark(at, "working");
      const ask = { text, style: get().film?.style ?? "custom", attachments, site };
      let board: Storyboard;
      let reply: string;
      let why: string;
      if (before) {
        const result = await atLeast(450, signal, reviseStoryboard(before.board, ask));
        if ("ask" in result) {
          lines.drop();
          keep({ messages: say(...extra, { type: "say", text: result.ask }) });
          return;
        }
        ({ board, reply } = result);
        why = text.trim() || "New pictures";
        if (result.format) applyFormat(result.format);
      } else {
        const result = await atLeast(700, signal, planStoryboard(ask));
        if ("ask" in result) {
          lines.drop();
          keep({ messages: say(...extra, { type: "say", text: result.ask }) });
          return;
        }
        ({ board, reply } = result);
        why = "First storyboard";
        if (result.format) applyFormat(result.format);
        rename(result.name);
      }
      lines.mark(at++, "done");

      lines.mark(at, "working");
      const checked = await atLeast(450, signal, checkStoryboard(board, get().attachments));
      lines.mark(at, "done");

      if (checked.board.style !== get().film?.style) {
        touch({ style: checked.board.style });
        keep({ style: checked.board.style });
        set((s) => ({ draft: { ...s.draft, style: checked.board.style } }));
      }
      const version = addVersion(checked.board, why.slice(0, 200));
      const words = [reply, ...checked.notes].join(" ");
      const told = say(...extra, { type: "say", text: words }, { type: "storyboard", versionId: version.id });
      keep({ messages: [lines.message(), ...told], versions: [version] });
      touch({});
      if (isWide()) set({ panel: { open: true, tab: "Preview", versionId: null } });
    } catch (error) {
      if (get().film?.id !== filmId) return;
      if (signal.aborted) {
        lines.drop();
        keep({ messages: say({ type: "say", text: "Stopped. Nothing changed." }) });
      } else {
        const told = say({ type: "failed", text: reasonOf(error, "Planning stopped unexpectedly."), retry: "plan" });
        keep({ messages: [lines.message(), ...told] });
      }
    } finally {
      if (running === controller) {
        running = null;
        set({ work: null });
      }
    }
  };

  return {
    films: [],
    projects: [],
    filmsState: "loading",
    film: null,
    opening: "no",
    messages: [],
    versions: [],
    attachments: [],
    draft: emptyDraft("custom", "16:9", ""),
    notice: "",
    work: null,
    studio: null,
    live: null,
    inWork: [],
    syncing: false,
    unsaved: false,
    panel: { open: false, tab: "Preview", versionId: null },
    files: {},

    start() {
      set({ filmsState: "loading" });
      listFilms().then(
        (films) => set((s) => ({ filmsState: "ready", films: [...s.films.filter((f) => !films.some((g) => g.id === f.id)), ...films] })),
        () => set({ filmsState: "failed" }),
      );
      listProjects().then(
        (projects) => set((s) => ({ projects: [...s.projects.filter((p) => !projects.some((q) => q.id === p.id)), ...projects] })),
        () => {},
      );
      watchWork();
      get().refreshStudio();
    },

    tidy(id, change) {
      const next = (f: Film): Film => ({
        ...f,
        ...(change.name && { name: change.name }),
        ...(change.pinned !== undefined && { pinned: change.pinned || undefined }),
        ...(change.archived !== undefined && { archived: change.archived || undefined }),
        ...(change.project !== undefined && { project: change.project ?? undefined }),
      });
      set((s) => ({
        films: s.films.map((f) => (f.id === id ? next(f) : f)),
        ...(s.film?.id === id && { film: next(s.film), ...(change.project !== undefined && { draft: { ...s.draft, project: change.project ?? undefined } }) }),
      }));
      save(() => saveFilm(id, change));
    },

    async duplicate(id) {
      try {
        // What is still on its way to the server belongs in the copy, too.
        saveEdit();
        await flush();
        const film = await copyFilm(id, newId());
        set((s) => ({ films: [film, ...s.films] }));
        return film.id;
      } catch (error) {
        set({ notice: reasonOf(error, "That film could not be copied.") });
        return null;
      }
    },

    async remove(id) {
      try {
        if (get().film?.id === id) running?.abort(LEFT);
        await deleteFilm(id);
        set((s) => ({ films: s.films.filter((f) => f.id !== id), inWork: s.inWork.filter((w) => w.filmId !== id) }));
        return true;
      } catch (error) {
        set({ notice: reasonOf(error, "That film could not be deleted.") });
        return false;
      }
    },

    addProject(name, first) {
      const now = new Date().toISOString();
      const project: Project = { id: newId(), name: name.trim().slice(0, 80) || "New project", notes: "", pictures: [], createdAt: now, updatedAt: now };
      set((s) => ({ projects: [...s.projects, project] }));
      save(() => createProject(project));
      if (first) get().tidy(first, { project: project.id });
      return project;
    },

    changeProject(id, change) {
      set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, ...change } : p)) }));
      save(() => saveProject(id, change));
    },

    async removeProject(id) {
      try {
        await flush();
        await deleteProject(id);
        const out = (f: Film): Film => (f.project === id ? { ...f, project: undefined } : f);
        set((s) => ({ projects: s.projects.filter((p) => p.id !== id), films: s.films.map(out), film: s.film && out(s.film), draft: s.draft.project === id ? { ...s.draft, project: undefined } : s.draft }));
        return true;
      } catch (error) {
        set({ notice: reasonOf(error, "That project could not be deleted.") });
        return false;
      }
    },

    refreshStudio(fresh = false) {
      studioStatus(fresh).then(
        (studio) => {
          set({ studio: asPicked(studio) });
          if (studio.checking) window.setTimeout(() => get().refreshStudio(), 2500);
        },
        () => set({ studio: { engine: false, providers: [], timings: {} } }),
      );
    },

    pick(ai, choice) {
      const name = get().studio?.providers.find((p) => p.id === ai)?.models.find((m) => m.id === choice.model)?.name ?? choice.model;
      try {
        window.localStorage.setItem(PICKS, JSON.stringify({ ...readPicks(), [ai]: { ...choice, name } }));
      } catch {
        // Without storage the pick lasts as long as the page.
      }
      set((s) => ({ studio: s.studio && { ...s.studio, providers: s.studio.providers.map((p) => (p.id === ai ? { ...p, ...choice, picked: true, gone: undefined } : p)) } }));
    },

    async setLogo(data) {
      const latest = get().versions.at(-1);
      if (!latest?.board.engine || get().work) return;
      set({ syncing: true });
      try {
        await syncNow();
        const engine = await uploadLogo(get().versions.at(-1)!.board.engine!, data);
        applyEngine(latest.id, engine);
      } catch (error) {
        set({ notice: reasonOf(error, "That logo could not be used.") });
      } finally {
        set({ syncing: false });
      }
    },

    setDraft: (next) => set((s) => ({ draft: { ...s.draft, ...next } })),

    addFiles(files) {
      const images = files.filter(isImage).slice(0, 8);
      const videos = files.filter(isVideo).slice(0, 1);
      set({
        notice:
          images.length + videos.length
            ? ""
            : "That file type does not work here. Use images, or an mp4, webm or mov video up to 200 MB.",
      });
      const begin = (kind: "images" | "video", name: string, read: (signal: AbortSignal) => Promise<Attachment["pictures"]>) => {
        const id = newId();
        const reader = new AbortController();
        readers.set(id, reader);
        const entry: DraftAttachment = { id, kind, use: "product", name, note: "", pictures: [], state: "reading" };
        set((s) => ({ draft: { ...s.draft, attachments: [...s.draft.attachments, entry] } }));
        const settle = (next: Partial<DraftAttachment>) =>
          set((s) => ({
            draft: { ...s.draft, attachments: s.draft.attachments.map((a) => (a.id === id ? { ...a, ...next } : a)) },
          }));
        read(reader.signal)
          .then(
            (pictures) => settle({ pictures, state: "ready" }),
            (error) => settle({ state: "failed", problem: reasonOf(error, "That file could not be read.") }),
          )
          .finally(() => readers.delete(id));
      };
      if (images.length) {
        begin("images", images.length === 1 ? images[0].name : `${images.length} images`, () => Promise.all(images.map(readImage)));
      }
      for (const video of videos) begin("video", video.name, (signal) => readFrames(video, signal));
    },

    addLink(raw) {
      const link = raw.trim().replace(/[),.;!?]+$/, "");
      if (!findLinks(link).length) {
        set({ notice: "That does not look like a web address." });
        return;
      }
      if (/^(?:[a-z]+:\/\/)?(?:localhost|127\.|10\.|192\.168\.|\[?::1)/i.test(link)) {
        set({ notice: "That address is not on the public web." });
        return;
      }
      const name = link.replace(/^[a-z]+:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
      const entry: DraftAttachment = { id: newId(), kind: "link", use: "product", name, link, note: "", pictures: [], state: "ready" };
      set((s) => ({
        notice: "",
        draft: s.draft.attachments.some((a) => a.name === name || a.link === link)
          ? s.draft
          : { ...s.draft, attachments: [...s.draft.attachments, entry] },
      }));
    },

    changeAttachment: (id, next) =>
      set((s) => ({
        draft: { ...s.draft, attachments: s.draft.attachments.map((a) => (a.id === id ? { ...a, ...next } : a)) },
      })),

    removeAttachment(id) {
      readers.get(id)?.abort();
      set((s) => ({ draft: { ...s.draft, attachments: s.draft.attachments.filter((a) => a.id !== id) } }));
    },

    removePicture: (id, pictureId) =>
      set((s) => ({
        draft: {
          ...s.draft,
          attachments: s.draft.attachments
            .map((a) => (a.id === id ? { ...a, pictures: a.pictures.filter((p) => p.id !== pictureId) } : a))
            .filter((a) => a.kind === "link" || a.state !== "ready" || a.pictures.length > 0),
        },
      })),

    async open(id) {
      if (get().film?.id === id) return;
      leave();
      set({ film: null, work: null, messages: [], versions: [], attachments: [], opening: "yes", notice: "", panel: { open: false, tab: "Preview", versionId: null } });
      try {
        const record = await loadFilm(id);
        set((s) => ({
          film: record.film,
          messages: record.messages,
          versions: record.versions,
          attachments: record.attachments,
          opening: "no",
          // A film goes on with the AI it was made with, whatever was picked for another one since.
          draft: emptyDraft(record.film.style, record.film.format, sentTo(record.messages) ?? usePreferences.getState().ai, record.film.project),
          panel: { ...s.panel, open: record.versions.length > 0 && isWide() },
        }));
        void goOn(record.film);
        for (const message of record.messages) {
          if (message.body.type !== "film") continue;
          const { versionId } = message.body;
          for (const { frame, url } of message.body.files) {
            if (url) {
              set((s) => ({ files: { ...s.files, [fileKey(versionId, frame)]: url } }));
              continue;
            }
            const blob = await findFile(fileKey(versionId, frame));
            if (blob && get().film?.id === id) {
              set((s) => ({ files: { ...s.files, [fileKey(versionId, frame)]: URL.createObjectURL(blob) } }));
            }
          }
        }
      } catch (error) {
        const gone = error instanceof PlainError && error.message.includes("not here");
        set({ opening: gone ? "missing" : "failed" });
      }
    },

    clear() {
      if (!get().film && get().opening === "no") return;
      leave();
      const { style, format, project } = get().draft;
      const ai = usePreferences.getState().ai;
      set({
        film: null,
        work: null,
        opening: "no",
        messages: [],
        versions: [],
        attachments: [],
        notice: "",
        // The next film stays in the project one is working in.
        draft: emptyDraft(style, format, ai, project),
        panel: { open: false, tab: "Preview", versionId: null },
      });
    },

    send() {
      const { draft, work } = get();
      const text = draft.text.trim().slice(0, 20_000);
      if (work || draft.attachments.some((a) => a.state === "reading")) return;
      // Say what is missing before the message leaves the box.
      const problem = blocked();
      if (problem) return refuse(problem);
      const ai = chosenAi(draft.ai, get().studio);
      for (const link of findLinks(text)) get().addLink(link);
      const added = get()
        .draft.attachments.filter((a) => a.state === "ready")
        .map(plainAttachment);
      if (!text && !added.length) return;

      if (!get().film) {
        const name = (text || added[0].name).replace(/\s+/g, " ").slice(0, 60);
        const film: Film = { id: newId(), name, style: draft.style, format: draft.format, updatedAt: new Date().toISOString(), ...(draft.project && { project: draft.project }) };
        set((s) => ({ film, films: [film, ...s.films] }));
        save(() => createFilm(film));
        window.history.pushState(null, "", `/films/${film.id}`);
      } else {
        const { id, style, format, project } = get().film!;
        if (style !== draft.style || format !== draft.format) {
          touch({ style: draft.style, format: draft.format });
          keep({ style: draft.style, format: draft.format });
        }
        // A film that was taken back to its beginning can be given another project there.
        if (!get().messages.length && project !== draft.project) get().tidy(id, { project: draft.project ?? null });
      }

      const told = say({ type: "you", text, attachmentIds: added.map((a) => a.id), style: draft.style, format: draft.format, ...(ai && { ai }) });
      set((s) => ({
        attachments: [...s.attachments, ...added],
        draft: { ...s.draft, text: "", attachments: [] },
        notice: "",
      }));
      keep({ messages: told, attachments: added });
      void plan(text, added);
    },

    rewind(messageId) {
      if (get().work) return;
      const prompt = cutBack(messageId);
      if (!prompt) return;
      set((s) => ({
        draft: {
          ...s.draft,
          style: prompt.style,
          format: prompt.format,
          // Whatever was being written stays, below it.
          text: [prompt.text, s.draft.text.trim()].filter(Boolean).join("\n\n"),
          attachments: [...prompt.attachments, ...s.draft.attachments],
        },
      }));
    },

    resend(messageId, text) {
      if (get().work) return;
      const problem = blocked();
      if (problem) return refuse(problem);
      const waiting = get().draft;
      const prompt = cutBack(messageId);
      if (!prompt) return;
      set({ draft: { ...waiting, text, style: prompt.style, format: prompt.format, attachments: prompt.attachments } });
      get().send();
      // The composer keeps what was being written there.
      set((s) => ({ draft: { ...s.draft, text: waiting.text, attachments: waiting.attachments } }));
    },

    async fork(messageId) {
      const { film, work, messages, versions } = get();
      const at = messages.findIndex((m) => m.id === messageId);
      if (!film || work || forking || at < 0) return;
      const end = messages.slice(at + 1).find((m) => m.body.type === "you")?.at;
      const later = (x: { at: string }) => Boolean(end && x.at >= end);
      forking = true;
      try {
        // What is still on its way belongs in the fork, too.
        saveEdit();
        if (syncTimer) await syncNow();
        await flush();
        // The copy has files of its own in the engine, so the two films never touch each other.
        const made = await copyFilm(film.id, newId());
        const record = await loadFilm(made.id);
        const stays = record.messages.filter((m) => !later(m));
        const used = new Set(stays.flatMap((m) => (m.body.type === "you" ? m.body.attachmentIds : [])));
        const plain = film.name.replace(FORK, "").slice(0, 140);
        const count = get().films.filter((f) => f.name.startsWith(`${plain} (fork`)).length;
        const name = `${plain} (fork${count ? ` ${count + 1}` : ""})`;
        const kept = record.versions.filter((v) => !later(v));
        const back = kept.length < record.versions.length ? kept.at(-1) : undefined;
        const was = asItWas(kept, stays);
        await saveFilm(made.id, {
          name,
          ...was,
          ...(back && { versions: [dated(back)] }),
          remove: {
            messages: record.messages.filter(later).map((m) => m.id),
            versions: record.versions.filter(later).map((v) => v.id),
            attachments: record.attachments.filter((a) => !used.has(a.id)).map((a) => a.id),
          },
        });
        // Films made in this browser are kept by version, so the copies need theirs too.
        for (const m of stays) {
          if (m.body.type !== "film") continue;
          const { versionId, files } = m.body;
          const number = record.versions.find((v) => v.id === versionId)?.number;
          const from = versions.find((v) => v.number === number)?.id;
          for (const { frame, url } of files) {
            const blob = from && from !== versionId && !url ? await findFile(fileKey(from, frame)) : null;
            if (blob) await keepFile(fileKey(versionId, frame), blob);
          }
        }
        set((s) => ({ films: [{ ...made, name, ...was }, ...s.films] }));
        // The page opens it, unless the person has gone somewhere else meanwhile.
        if (get().film?.id === film.id && !get().work) window.history.pushState(null, "", `/films/${made.id}`);
      } catch (error) {
        set({ notice: reasonOf(error, "That film could not be forked.") });
      } finally {
        forking = false;
      }
    },

    stop() {
      running?.abort();
    },

    retry(kind) {
      if (get().work) return;
      const busy = kind === "plan" ? taken() : "";
      if (busy) return set({ notice: busy });
      set((s) => ({ messages: s.messages.filter((m, i) => !(i === s.messages.length - 1 && m.body.type === "failed")) }));
      if (kind === "render") {
        get().render();
        return;
      }
      deadLinks.clear();
      const last = get().messages.findLast((m) => m.body.type === "you")?.body;
      if (last?.type !== "you") return;
      void plan(last.text, get().attachments.filter((a) => last.attachmentIds.includes(a.id)));
    },

    render(draft) {
      const { film, work, versions, attachments } = get();
      const version = versions.at(-1);
      if (!film || work || !version) return;
      const controller = new AbortController();
      running = controller;
      const { signal } = controller;
      const frames = framesOf(film.format);
      set({ work: { kind: "render", label: "Rendering", percent: 0 } });
      const engine = version.board.engine;
      const lines = progress(engine ? ["Rendering"] : frames.map((frame) => (frames.length > 1 ? `Rendering ${frame}` : "Rendering")));

      if (engine) {
        void (async () => {
          let run = "";
          try {
            await syncNow();
            const started = await startRun({ kind: "render", filmId: film.id, format: film.format, draft: draft === true, engine: get().versions.at(-1)!.board.engine! });
            run = started.id;
            rendered(await engineRun(started, signal, lines), version.id, lines);
          } catch (error) {
            if (get().film?.id !== film.id) return;
            ended(error, signal, "render", lines, run);
          } finally {
            if (running === controller) {
              running = null;
              set({ work: null });
            }
          }
        })();
        return;
      }

      void (async () => {
        try {
          const pictures = Object.fromEntries(attachments.flatMap((a) => a.pictures.map((p) => [p.id, p.data])));
          lines.mark(0, "working");
          const [{ encodeFilm }, { renderSound }, assets] = await Promise.all([
            import("@/film/encode"),
            import("@/film/sound"),
            loadAssets(version.board, pictures),
          ]);
          const sound = await renderSound(version.board);
          const files: FileInfo[] = [];
          for (const [i, frame] of frames.entries()) {
            lines.mark(i, "working");
            const file = await encodeFilm({
              board: version.board,
              frame,
              assets,
              sound,
              signal,
              onProgress: (fraction) =>
                set((s) => ({ work: s.work && { ...s.work, percent: Math.round(((i + fraction) / frames.length) * 100) } })),
            });
            const key = fileKey(version.id, frame);
            void keepFile(key, file.blob);
            set((s) => ({ files: { ...s.files, [key]: URL.createObjectURL(file.blob) } }));
            files.push({ frame, extension: file.extension, bytes: file.blob.size });
            lines.mark(i, "done");
          }
          const done = { ...version, rendered: true };
          set((s) => ({ versions: s.versions.map((v) => (v.id === version.id ? done : v)) }));
          const told = say({ type: "film", versionId: version.id, files });
          tap("done");
          keep({ messages: [lines.message(), ...told], versions: [done] });
          touch({});
          if (isWide()) set({ panel: { open: true, tab: "Preview", versionId: null } });
        } catch (error) {
          if (get().film?.id !== film.id) return;
          if (signal.aborted) {
            lines.drop();
            keep({ messages: say({ type: "say", text: "Stopped. The storyboard is still here, so you can render again." }) });
          } else {
            const reason = error instanceof Error && error.message ? error.message : "Rendering stopped unexpectedly.";
            const told = say({ type: "failed", text: reason, retry: "render" });
            keep({ messages: [lines.message(), ...told] });
          }
        } finally {
          if (running === controller) {
            running = null;
            set({ work: null });
          }
        }
      })();
    },

    /** Edits change the open storyboard in place. Editing a rendered version starts a new one. */
    edit(change) {
      const latest = get().versions.at(-1);
      if (!latest || get().work) return;
      const board = change(latest.board);
      if (latest.rendered) {
        const version = addVersion(board, "Edited by hand");
        keep({ versions: [version] });
        if (board.engine) scheduleSync();
        return;
      }
      const next = { ...latest, board };
      set((s) => ({ versions: s.versions.map((v) => (v.id === latest.id ? next : v)) }));
      window.clearTimeout(editTimer);
      editTimer = window.setTimeout(saveEdit, 500);
      if (board.engine) scheduleSync();
    },

    restore(versionId) {
      const old = get().versions.find((v) => v.id === versionId);
      if (!old || get().work) return;
      const version = addVersion(dated(old).board, `Version ${old.number} restored`);
      const seconds = Math.round(filmSeconds(old.board));
      const told = say(
        { type: "say", text: `Version ${old.number} is back: ${old.board.shots.length} shots, ${seconds} seconds, in ${styleName(old.board.style)}.` },
        { type: "storyboard", versionId: version.id },
      );
      if (old.board.style !== get().film?.style) {
        touch({ style: old.board.style });
        keep({ style: old.board.style });
      }
      keep({ messages: told, versions: [version] });
    },

    setPanel: (next) => set((s) => ({ panel: { ...s.panel, ...next } })),
  };
});
