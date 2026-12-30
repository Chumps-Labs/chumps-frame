"use client";

import { create } from "zustand";
import { loadAssets } from "@/film/assets";
import { filmSeconds } from "@/film/timing";
import type { Frame, Storyboard } from "@/film/types";
import { styleName, type Format, type StyleId } from "@/presets/styles";
import { findFile, keepFile } from "@/api/fileStore";
import {
  checkStoryboard,
  createFilm,
  listFilms,
  loadFilm,
  planStoryboard,
  readLink,
  reviseStoryboard,
  saveFilm,
} from "@/api/mgsApiClient";
import { findLinks } from "@/api/mock/words";
import { editFilm, readRun, startRun, stopRun, studioStatus, uploadLogo } from "@/api/studioClient";
import type { AiId, AiProvider, EngineAi, EngineData, RunView, StudioStatus } from "@/api/studioTypes";
import {
  newId,
  PlainError,
  type Attachment,
  type FileInfo,
  type Film,
  type FilmChange,
  type Message,
  type MessageBody,
  type SiteFacts,
  type Step,
  type Use,
  type Version,
} from "@/api/types";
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
}

interface Work {
  kind: "plan" | "render";
  label: string;
  percent: number | null;
}

interface Studio {
  films: Film[];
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
  /** Hand edits are on their way into the engine. */
  syncing: boolean;
  unsaved: boolean;
  panel: { open: boolean; tab: Tab; versionId: string | null };
  /** Object URLs of finished files, by version and frame. */
  files: Record<string, string>;

  start: () => void;
  refreshStudio: (fresh?: boolean) => void;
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
const ORDER: EngineAi[] = ["qwen", "chatgpt", "claude", "api"];

export function chosenAi(draft: AiId | "", studio: StudioStatus | null): AiId | "" {
  if (draft) return draft;
  return ORDER.find((id) => studio?.providers.some((p) => p.id === id && p.ready)) ?? "";
}

const FORK = / \(fork(?: \d+)?\)$/;

const isWide = () => window.matchMedia("(min-width: 1024px)").matches;

let lastStamp = 0;
/** Always later than the one before, so the thread keeps its order. */
function stamp(): string {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return new Date(lastStamp).toISOString();
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      window.clearTimeout(timer);
      reject(new DOMException("Stopped", "AbortError"));
    });
  });

/** A step stays up long enough to be read. */
async function atLeast<T>(ms: number, signal: AbortSignal, act: Promise<T>): Promise<T> {
  const [result] = await Promise.all([act, pause(ms, signal)]);
  return result;
}

const emptyDraft = (style: StyleId, format: Format, ai: AiId | ""): Draft => ({ text: "", style, format, ai, attachments: [] });

/** Asks about a run until it finishes. A few failed asks are forgiven: the work carries on in the server. */
async function follow(id: string, signal: AbortSignal, seen: (view: RunView) => void): Promise<RunView> {
  let misses = 0;
  for (;;) {
    await pause(1200, signal);
    try {
      const view = await readRun(id);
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
let editTimer = 0;
const readers = new Map<string, AbortController>();
/** Links that did not open. They are left out until someone presses Retry. */
const deadLinks = new Set<string>();

export const useStudio = create<Studio>()((set, get) => {
  /* Saving: one request at a time, in order. A failed one waits and goes again. */
  const queue: (() => Promise<unknown>)[] = [];
  let flushing = false;
  let retryTimer = 0;
  let wait = 4000;
  const flush = async () => {
    if (flushing) return;
    flushing = true;
    window.clearTimeout(retryTimer);
    while (queue.length) {
      try {
        await queue[0]();
        queue.shift();
        wait = 4000;
        if (get().unsaved) set({ unsaved: false });
      } catch {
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
    const kept = versions.filter((v) => v.at < prompt.at);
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
    keep({ remove: { messages: gone.map((m) => m.id), versions: versions.filter((v) => !kept.includes(v)).map((v) => v.id), attachments: [...used] } });
    touch({});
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
    return provider && !provider.ready ? `${provider.name}: ${provider.note}` : "";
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

  /** Follows one engine run, showing its steps in the thread. Stopping the screen stops the run. */
  const engineRun = async (
    request: Parameters<typeof startRun>[0],
    signal: AbortSignal,
    lines: ReturnType<typeof progress>,
  ): Promise<RunView> => {
    const started = await startRun(request);
    const stop = () => void stopRun(started.id).catch(() => {});
    signal.addEventListener("abort", stop);
    try {
      const view = await follow(started.id, signal, (v) => {
        lines.set(v.steps);
        const now = v.steps.findLast((s) => s.state === "working")?.label ?? v.steps.at(-1)?.label;
        set((s) => ({ work: s.work && { ...s.work, label: [now, v.detail].filter(Boolean).join(": ") || s.work.label, percent: v.percent } }));
      });
      if (view.state === "stopped") throw new DOMException("Stopped", "AbortError");
      if (view.state === "failed") {
        lines.set(view.steps);
        throw new PlainError(view.error ?? "The engine run failed.");
      }
      return view;
    } finally {
      signal.removeEventListener("abort", stop);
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

  /** Leaving a film stops its work and saves its last edit first. */
  const leave = () => {
    running?.abort();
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
    const text = previous ? latest : get().messages.flatMap((m) => (m.body.type === "you" ? [m.body.text] : [])).join("\n");
    const attachments = previous ? sent : get().attachments;
    set({ work: { kind: "plan", label: "Starting", percent: null } });
    const lines = progress(["Starting"]);
    try {
      if (previous) await syncNow();
      const palette = await readColours(attachments.filter((a) => a.use === "look").flatMap((a) => a.pictures));
      const view = await engineRun(
        {
          kind: "plan",
          filmId: film.id,
          ai,
          text: text.slice(0, 12_000),
          style: film.style,
          format: film.format,
          attachments,
          palette,
          previous: previous && get().versions.at(-1)?.board.engine,
        },
        signal,
        lines,
      );
      const result = view.result ?? {};
      if (result.ask || !result.board) {
        lines.drop();
        keep({ messages: say({ type: "say", text: result.ask ?? "The engine sent no storyboard. Try again." }) });
        return;
      }
      if (!previous && result.name) {
        rename(result.name);
      }
      const version = addVersion(result.board, (previous ? text.trim() || "New pictures" : "First storyboard").slice(0, 200));
      const told = say({ type: "say", text: (result.reply ?? "Here is the storyboard.").slice(0, 4000) }, { type: "storyboard", versionId: version.id });
      tap("done");
      keep({ messages: [lines.message(), ...told], versions: [version] });
      touch({});
      if (isWide()) set({ panel: { open: true, tab: "Preview", versionId: null } });
    } catch (error) {
      if (get().film?.id !== film.id) return;
      if (signal.aborted) {
        lines.drop();
        keep({ messages: say({ type: "say", text: "Stopped. Nothing changed." }) });
      } else {
        const told = say({ type: "failed", text: reasonOf(error, "Planning stopped unexpectedly.").slice(0, 1000), retry: "plan" });
        keep({ messages: [lines.message(), ...told] });
      }
    } finally {
      if (running === controller) {
        running = null;
        set({ work: null });
      }
    }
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
      get().refreshStudio();
    },

    refreshStudio(fresh = false) {
      studioStatus(fresh).then(
        (studio) => set({ studio }),
        () => set({ studio: { engine: false, providers: [] } }),
      );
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
          draft: emptyDraft(record.film.style, record.film.format, s.draft.ai),
          panel: { ...s.panel, open: record.versions.length > 0 && isWide() },
        }));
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
      const { style, format, ai } = get().draft;
      set({
        film: null,
        work: null,
        opening: "no",
        messages: [],
        versions: [],
        attachments: [],
        notice: "",
        draft: emptyDraft(style, format, ai),
        panel: { open: false, tab: "Preview", versionId: null },
      });
    },

    send() {
      const { draft, work } = get();
      const text = draft.text.trim();
      if (work || draft.attachments.some((a) => a.state === "reading")) return;
      // Say what is missing before the message leaves the box.
      const problem = blocked();
      if (problem) return refuse(problem);
      for (const link of findLinks(text)) get().addLink(link);
      const added = get()
        .draft.attachments.filter((a) => a.state === "ready")
        .map(plainAttachment);
      if (!text && !added.length) return;

      if (!get().film) {
        const name = (text || added[0].name).replace(/\s+/g, " ").slice(0, 60);
        const film: Film = { id: newId(), name, style: draft.style, format: draft.format, updatedAt: new Date().toISOString() };
        set((s) => ({ film, films: [film, ...s.films] }));
        save(() => createFilm(film));
        window.history.pushState(null, "", `/films/${film.id}`);
      } else if (get().film?.style !== draft.style || get().film?.format !== draft.format) {
        touch({ style: draft.style, format: draft.format });
        keep({ style: draft.style, format: draft.format });
      }

      const told = say({ type: "you", text, attachmentIds: added.map((a) => a.id), style: draft.style, format: draft.format });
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
      const { film, work, messages, versions, attachments, files } = get();
      const at = messages.findIndex((m) => m.id === messageId);
      if (!film || work || at < 0) return;
      saveEdit();
      const next = messages.findIndex((m, i) => i > at && m.body.type === "you");
      const until = next < 0 ? messages.length : next;
      const end = next < 0 ? null : messages[next].at;

      // Everything gets an id of its own, so the two films never touch each other.
      const ids = new Map<string, string>();
      const fresh = (id: string) => ids.get(id) ?? ids.set(id, newId()).get(id)!;
      const newVersions = versions.filter((v) => !end || v.at < end).map((v) => ({ ...v, id: fresh(v.id) }));
      const used = new Set(messages.slice(0, until).flatMap((m) => (m.body.type === "you" ? m.body.attachmentIds : [])));
      const newAttachments = attachments.filter((a) => used.has(a.id)).map((a) => ({ ...a, id: fresh(a.id) }));
      const newMessages = messages.slice(0, until).map((m): Message => {
        const { body } = m;
        const copy = { id: fresh(m.id), at: m.at };
        if (body.type === "you") return { ...copy, body: { ...body, attachmentIds: body.attachmentIds.map(fresh) } };
        if (body.type === "storyboard" || body.type === "film") return { ...copy, body: { ...body, versionId: fresh(body.versionId) } };
        return { ...copy, body };
      });

      const name = `${film.name.replace(FORK, "").slice(0, 140)}`;
      const count = get().films.filter((f) => f.name.startsWith(`${name} (fork`)).length;
      const copy: Film = { ...film, id: newId(), name: `${name} (fork${count ? ` ${count + 1}` : ""})`, updatedAt: new Date().toISOString() };

      // Films made in this browser are kept by version, so the copies need theirs too.
      const newFiles: Record<string, string> = {};
      for (const m of messages.slice(0, until)) {
        if (m.body.type !== "film") continue;
        for (const { frame } of m.body.files) {
          const from = fileKey(m.body.versionId, frame);
          const to = fileKey(fresh(m.body.versionId), frame);
          if (files[from]) newFiles[to] = files[from];
          const blob = files[from]?.startsWith("blob:") ? await findFile(from) : null;
          if (blob) void keepFile(to, blob);
        }
      }
      if (get().film?.id !== film.id || get().work) return;

      leave();
      set((s) => ({
        film: copy,
        films: [copy, ...s.films],
        messages: newMessages,
        versions: newVersions,
        attachments: newAttachments,
        files: { ...s.files, ...newFiles },
        notice: "",
        draft: emptyDraft(copy.style, copy.format, s.draft.ai),
        panel: { ...s.panel, versionId: null, open: s.panel.open && newVersions.length > 0 },
      }));
      save(() => createFilm(copy));
      // In parts, since pictures and storyboards can be large.
      const parts = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
      for (const some of parts(newAttachments, 4)) keep({ attachments: some });
      for (const some of parts(newVersions, 5)) keep({ versions: some });
      for (const some of parts(newMessages, 50)) keep({ messages: some });
      window.history.pushState(null, "", `/films/${copy.id}`);
    },

    stop() {
      running?.abort();
    },

    retry(kind) {
      if (get().work) return;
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
          try {
            await syncNow();
            const view = await engineRun(
              { kind: "render", filmId: film.id, format: film.format, draft: draft === true, engine: get().versions.at(-1)!.board.engine! },
              signal,
              lines,
            );
            const files: FileInfo[] = view.result?.files ?? [];
            const current = get().versions.find((v) => v.id === version.id)!;
            const done = { ...current, rendered: true };
            set((s) => ({
              versions: s.versions.map((v) => (v.id === version.id ? done : v)),
              files: { ...s.files, ...Object.fromEntries(files.map((f) => [fileKey(version.id, f.frame), f.url!])) },
            }));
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
              const told = say({ type: "failed", text: reasonOf(error, "Rendering stopped unexpectedly.").slice(0, 1000), retry: "render" });
              keep({ messages: [lines.message(), ...told] });
            }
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
      const version = addVersion(old.board, `Version ${old.number} restored`);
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
