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
  engineStatus,
  listFilms,
  loadFilm,
  planStoryboard,
  readLink,
  reviseStoryboard,
  saveFilm,
} from "@/api/mgsApiClient";
import { findLinks } from "@/api/mock/words";
import {
  newId,
  PlainError,
  type Attachment,
  type EngineStatus,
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
import { isImage, isVideo, readFrames, readImage, shrinkPicture } from "@/api/videoFrames";

export type Tab = "Preview" | "Storyboard" | "Brand";

export interface DraftAttachment extends Attachment {
  state: "reading" | "ready" | "failed";
  problem?: string;
}

interface Draft {
  text: string;
  style: StyleId;
  format: Format;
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
  engine: EngineStatus | null;
  unsaved: boolean;
  panel: { open: boolean; tab: Tab; versionId: string | null };
  /** Object URLs of finished files, by version and frame. */
  files: Record<string, string>;

  start: () => void;
  setDraft: (next: Partial<Draft>) => void;
  addFiles: (files: File[]) => void;
  addLink: (link: string) => void;
  changeAttachment: (id: string, next: { use?: Use; note?: string }) => void;
  removeAttachment: (id: string) => void;
  removePicture: (id: string, pictureId: string) => void;
  open: (id: string) => Promise<void>;
  clear: () => void;
  send: () => void;
  stop: () => void;
  retry: (kind: "plan" | "render") => void;
  render: () => void;
  edit: (change: (board: Storyboard) => Storyboard) => void;
  restore: (versionId: string) => void;
  setPanel: (next: Partial<Studio["panel"]>) => void;
}

export const framesOf = (format: Format): Frame[] => (format === "both" ? ["16:9", "9:16"] : [format]);
export const fileKey = (versionId: string, frame: Frame) => `${versionId}:${frame}`;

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

const emptyDraft = (style: StyleId, format: Format): Draft => ({ text: "", style, format, attachments: [] });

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
      message: (): Message => ({ ...message, body: { type: "progress", steps } }),
    };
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
  };

  const plan = async (latest: string, sent: Attachment[]) => {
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
        touch({ name: result.name });
        keep({ name: result.name });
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
    draft: emptyDraft("custom", "16:9"),
    notice: "",
    work: null,
    engine: null,
    unsaved: false,
    panel: { open: false, tab: "Preview", versionId: null },
    files: {},

    start() {
      set({ filmsState: "loading" });
      listFilms().then(
        (films) => set((s) => ({ filmsState: "ready", films: [...s.films.filter((f) => !films.some((g) => g.id === f.id)), ...films] })),
        () => set({ filmsState: "failed" }),
      );
      engineStatus().then(
        (engine) => set({ engine }),
        () => set({ engine: { mode: "demo", engine: "missing", planner: false } }),
      );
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
        draft: s.draft.attachments.some((a) => a.name === name)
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
          draft: emptyDraft(record.film.style, record.film.format),
          panel: { ...s.panel, open: record.versions.length > 0 && isWide() },
        }));
        for (const message of record.messages) {
          if (message.body.type !== "film") continue;
          const { versionId } = message.body;
          for (const { frame } of message.body.files) {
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
      const { style, format } = get().draft;
      set({
        film: null,
        work: null,
        opening: "no",
        messages: [],
        versions: [],
        attachments: [],
        notice: "",
        draft: emptyDraft(style, format),
        panel: { open: false, tab: "Preview", versionId: null },
      });
    },

    send() {
      const { draft, work } = get();
      const text = draft.text.trim();
      if (work || draft.attachments.some((a) => a.state === "reading")) return;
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

    render() {
      const { film, work, versions, attachments } = get();
      const version = versions.at(-1);
      if (!film || work || !version) return;
      const controller = new AbortController();
      running = controller;
      const { signal } = controller;
      const frames = framesOf(film.format);
      set({ work: { kind: "render", label: "Rendering", percent: 0 } });
      const lines = progress(frames.map((frame) => (frames.length > 1 ? `Rendering ${frame}` : "Rendering")));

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
        return;
      }
      const next = { ...latest, board };
      set((s) => ({ versions: s.versions.map((v) => (v.id === latest.id ? next : v)) }));
      window.clearTimeout(editTimer);
      editTimer = window.setTimeout(saveEdit, 500);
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
