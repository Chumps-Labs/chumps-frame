"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { WatchingSticker } from "@/mascot/WatchingSticker";
import { isStyleId } from "@/presets/styles";
import { Button, IconButton, PixelButton } from "@/ui/Button";
import { Folder, Layout } from "@/ui/icons";
import { useLoadPreferences, usePreferences } from "@/ui/preferences";
import { ResizeHandle } from "@/ui/ResizeHandle";
import { Composer } from "./Composer";
import { sendEstimate } from "./estimates";
import { PixelSnow } from "./PixelSnow";
import { ProjectDialog } from "./ProjectDialog";
import { ProjectPicker } from "./ProjectPicker";
import { Sidebar } from "./Sidebar";
import { StatusBar } from "./StatusBar";
import { chosenAi, madeHere, useStudio } from "./store";
import { Thread } from "./Thread";

// Neither is on the first screen, so their code comes when they open.
const PreviewPanel = dynamic(() => import("./PreviewPanel").then((m) => m.PreviewPanel), { ssr: false });
const Settings = dynamic(() => import("./Settings").then((m) => m.Settings), { ssr: false });

/** The conversation never gets narrower than this, in px. Matches `lg:min-w-` on it. */
const CHAT = 380;
/** Nor the film panel than this. */
const FILM = 340;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** A normal chat: past films on the left, the conversation in the middle, the film on the right. */
export function Dashboard() {
  useLoadPreferences();
  const id = usePathname().split("/")[2] ?? null;
  const input = useRef<HTMLTextAreaElement>(null);
  const [sidebar, setSidebar] = useState(true);
  const [drawer, setDrawer] = useState(false);
  /** Empty until the settings are first asked for. */
  const [settings, setSettings] = useState<boolean>();
  const [dropping, setDropping] = useState(false);
  const [about, setAbout] = useState<string | null>(null);

  const film = useStudio((s) => s.film);
  const opening = useStudio((s) => s.opening);
  const draft = useStudio((s) => s.draft);
  const notice = useStudio((s) => s.notice);
  const working = useStudio((s) => Boolean(s.work));
  const messages = useStudio((s) => s.messages.length);
  const versions = useStudio((s) => s.versions.length);
  const panelOpen = useStudio((s) => s.panel.open);
  const status = useStudio((s) => s.studio);
  const inWork = useStudio((s) => s.inWork);
  const films = useStudio((s) => s.films);
  const project = useStudio((s) => s.projects.find((p) => p.id === s.film?.project));
  const latest = useStudio((s) => s.versions.at(-1));
  const snow = usePreferences((s) => s.snow);
  const sidebarWidth = usePreferences((s) => s.sidebarWidth);
  const filmWidth = usePreferences((s) => s.filmWidth);
  const setPreferences = usePreferences((s) => s.set);
  const filming = panelOpen && versions > 0;
  const studio = useStudio.getState();
  const ai = chosenAi(draft.ai, status);
  const provider = status?.providers.find((p) => p.id === ai);
  const ready = provider?.ready;
  const other = madeHere(inWork, film?.id);
  const busy = other && { film: other.filmId, name: films.find((f) => f.id === other.filmId)?.name ?? "another film", percent: other.percent };
  const made = latest?.board.engine;
  const estimate =
    status?.engine && ai && ai !== "demo" && ready && !working
      ? sendEstimate(
          ai,
          status,
          draft.style,
          draft.attachments,
          made ? { drawn: made.video.shots.some((s) => s.type === "custom"), shots: made.video.shots.length } : null,
          draft.text,
        )
      : undefined;

  useEffect(() => {
    const { start, setDraft, refreshStudio } = useStudio.getState();
    start();
    // The style picked on the landing page wins over the saved default.
    const chosen = new URLSearchParams(window.location.search).get("style");
    const saved = usePreferences.getState();
    setDraft({ style: isStyleId(chosen) ? chosen : saved.style, format: saved.format, ai: saved.ai });
    // The engine or a model may be started after the page is opened.
    const again = window.setInterval(() => refreshStudio(), 15_000);
    return () => window.clearInterval(again);
  }, []);

  useEffect(() => {
    if (id) void useStudio.getState().open(id);
    else useStudio.getState().clear();
  }, [id]);

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (event.key === "/" && !isTyping(event.target) && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        input.current?.focus();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        if (window.matchMedia("(min-width: 1024px)").matches) setSidebar((open) => !open);
        else setDrawer((open) => !open);
      } else if (event.key === "Escape" && !document.querySelector("dialog[open]")) {
        setDrawer((open) => {
          if (!open) useStudio.getState().setPanel({ open: false });
          return false;
        });
      }
    };
    const paste = (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])];
      if (!files.length) return;
      event.preventDefault();
      useStudio.getState().addFiles(files);
    };
    window.addEventListener("keydown", keys);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("keydown", keys);
      window.removeEventListener("paste", paste);
    };
  }, []);

  const composer = (
    <Composer
      inputRef={input}
      text={draft.text}
      onText={(text) => studio.setDraft({ text })}
      style={draft.style}
      onStyle={(style) => studio.setDraft({ style })}
      format={draft.format}
      onFormat={(format) => studio.setDraft({ format })}
      attachments={draft.attachments}
      onAttachment={studio.changeAttachment}
      onRemove={studio.removeAttachment}
      onRemovePicture={studio.removePicture}
      onFiles={studio.addFiles}
      onLink={studio.addLink}
      notice={notice}
      working={working}
      onSend={studio.send}
      onStop={studio.stop}
      following={versions > 0}
      hint={!film}
      estimate={estimate}
      ai={ai}
      providers={status?.providers}
      busy={busy}
      onAi={(ai) => {
        studio.setDraft({ ai });
        usePreferences.getState().set({ ai });
      }}
    />
  );

  const side = (
    <Sidebar
      onHide={() => {
        setSidebar(false);
        setDrawer(false);
      }}
      onSettings={() => {
        setDrawer(false);
        setSettings(true);
      }}
      onChoose={() => setDrawer(false)}
    />
  );

  return (
    <div
      className="flex h-dvh flex-col overflow-hidden"
      onDragOver={(event) => {
        if (![...event.dataTransfer.types].includes("Files")) return;
        event.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDropping(false);
        const files = [...event.dataTransfer.files];
        if (files.length) studio.addFiles(files);
      }}
    >
      <div className="flex min-h-0 flex-1">
        {sidebar && (
          <>
            <div id="sidebar" className="hidden w-(--sidebar,260px) min-w-[200px] shrink lg:block">
              {side}
            </div>
            <ResizeHandle
              label="Sidebar width"
              controls="sidebar"
              side="left"
              variable="--sidebar"
              width={sidebarWidth}
              min={200}
              max={440}
              keep={CHAT}
              yields={{ id: "film-column", min: FILM }}
              onWidth={(width) => setPreferences({ sidebarWidth: width })}
              onCollapse={() => setSidebar(false)}
            />
          </>
        )}
        {drawer && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div className="w-[280px] max-w-[85vw]">{side}</div>
            <button type="button" aria-label="Close menu" className="flex-1 bg-ink/50" onClick={() => setDrawer(false)} />
          </div>
        )}

        <main id="main" className="on-ground @container relative isolate flex min-w-0 flex-1 flex-col lg:min-w-[380px]">
          {/* One snowfall behind everything, so it goes on while a film is made. */}
          {snow && <PixelSnow busy={working} />}
          <div className="flex min-h-14 flex-none items-center gap-2 px-3 pt-2">
            <span className={sidebar ? "lg:hidden" : ""}>
              <IconButton
                label="Show sidebar"
                onClick={() => {
                  if (window.matchMedia("(min-width: 1024px)").matches) setSidebar(true);
                  else setDrawer(true);
                }}
              >
                <Layout className="icon" aria-hidden />
              </IconButton>
            </span>
            {project && (
              <PixelButton onClick={() => setAbout(project.id)} title="Notes and pictures of this project" className="flex min-h-10 max-w-[40%] flex-none items-center gap-2 px-2 text-ink-2">
                <Folder className="icon" aria-hidden />
                <span className="min-w-0 truncate">{project.name}</span>
              </PixelButton>
            )}
            {film && <h1 className="line-clamp-2 min-w-0 px-1 py-1 text-lg leading-snug tracking-[-0.02em] [overflow-wrap:anywhere]">{film.name}</h1>}
            {versions > 0 && !panelOpen && (
              <span className="ml-auto">
                <Button variant="secondary" size="m" onClick={() => studio.setPanel({ open: true })}>
                  Preview
                </Button>
              </span>
            )}
          </div>

          {opening === "yes" ? (
            <p className="mx-auto w-full max-w-[760px] flex-1 px-4 pt-4 text-ink-2">Opening your film</p>
          ) : opening === "missing" || opening === "failed" ? (
            <div className="mx-auto grid w-full max-w-[760px] flex-1 content-start justify-items-start gap-4 px-4 pt-4">
              <p>
                {opening === "missing"
                  ? "That film is not here. It may have been made in another browser."
                  : "That film did not load. Check your connection, then retry."}
              </p>
              {opening === "failed" && id ? (
                <Button variant="secondary" size="m" onClick={() => void studio.open(id)}>
                  Retry
                </Button>
              ) : (
                <Button href="/films">New film</Button>
              )}
            </div>
          ) : messages > 0 ? (
            <>
              <Thread />
              <div className="mx-auto w-full max-w-[760px] flex-none px-4 pb-1">{composer}</div>
            </>
          ) : (
            <div className="scroll-thin flex flex-1 flex-col overflow-y-auto">
              <div className="m-auto w-full max-w-[760px] px-4 pt-2 pb-[6vh]">
                <WatchingSticker first width={184} tilt={-4} className="-ml-6" />
                <h1 className="mt-1 mb-6 text-[clamp(32px,7cqw,56px)] tracking-[-0.045em]">What are we launching?</h1>
                <ProjectPicker />
                {composer}
              </div>
            </div>
          )}

          {dropping && (
            <div className="pointer-events-none absolute inset-3 z-30 grid place-items-center rounded-xl border-2 border-blue bg-ground">
              <p className="text-xl font-medium">Drop images or a video here</p>
            </div>
          )}
        </main>

        {filming && (
          <>
            <ResizeHandle
              label="Film panel width"
              controls="film-column"
              side="right"
              variable="--film"
              width={filmWidth}
              min={FILM}
              max={1400}
              keep={CHAT}
              onWidth={(width) => setPreferences({ filmWidth: width })}
              onCollapse={() => studio.setPanel({ open: false })}
            />
            <div id="film-column" className="lg:w-(--film,42%) lg:min-w-[340px] lg:shrink-[999]">
              <PreviewPanel />
            </div>
          </>
        )}
      </div>
      <StatusBar />
      {settings !== undefined && <Settings open={settings} onClose={() => setSettings(false)} />}
      <ProjectDialog id={about} onClose={() => setAbout(null)} />
    </div>
  );
}
