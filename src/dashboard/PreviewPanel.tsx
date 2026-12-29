"use client";

import { useEffect, useRef, useState } from "react";
import type { FileInfo, Version } from "@/api/types";
import { useFilmAssets } from "@/film/assets";
import { Player, type PlayerHandle } from "@/film/Player";
import { filmSeconds, restTime } from "@/film/timing";
import type { Frame } from "@/film/types";
import { styleName } from "@/presets/styles";
import { Button, IconButton, PixelButton } from "@/ui/Button";
import { humanDate, humanDateInline } from "@/ui/dates";
import { Check, ChevronDown, Close } from "@/ui/icons";
import { Popover } from "@/ui/Popover";
import { Tabs } from "@/ui/Tabs";
import { BrandFields } from "./BrandFields";
import { EngineBrand } from "./EngineBrand";
import { EnginePreview } from "./EnginePreview";
import { ShotList } from "./ShotList";
import { framesOf, useStudio, type Tab } from "./store";
import { Downloads, usePictures } from "./Thread";

const TABS = ["Preview", "Storyboard", "Brand"] as const satisfies readonly Tab[];

function VersionMenu({ version }: { version: Version }) {
  const versions = useStudio((s) => s.versions);
  const { setPanel } = useStudio.getState();
  const latest = versions.at(-1);
  return (
    <Popover
      label={`Version ${version.number}. Show all versions`}
      panelClassName="top-[calc(100%+4px)] left-0 max-h-80 w-72 overflow-y-auto p-2 scroll-thin"
      triggerClassName="inline-flex min-h-10 items-center gap-1 px-2 text-base font-medium"
      trigger={
        <>
          Version {version.number}
          <ChevronDown className="icon" aria-hidden />
        </>
      }
    >
      {(close) =>
        [...versions].reverse().map((v) => (
          <PixelButton
            key={v.id}
            onClick={() => {
              setPanel({ versionId: v.id === latest?.id ? null : v.id });
              close();
            }}
            className="flex w-full items-start gap-2 px-2 py-2 text-left"
          >
            <span className="grid size-6 flex-none place-items-center">{v.id === version.id && <Check className="icon" aria-hidden />}</span>
            <span className="min-w-0">
              <span className="block font-medium">
                Version {v.number}, {humanDate(v.at)}
              </span>
              <span className="block text-base text-ink-2">{v.why}</span>
            </span>
          </PixelButton>
        ))
      }
    </Popover>
  );
}

function PreviewTab({ version, files }: { version: Version; files: FileInfo[] }) {
  const format = useStudio((s) => s.film?.format ?? "16:9");
  const work = useStudio((s) => s.work);
  const { render } = useStudio.getState();
  const pictures = usePictures();
  const player = useRef<PlayerHandle>(null);
  const frames = framesOf(format);
  const [picked, setPicked] = useState<Frame>("16:9");
  const frame = frames.includes(picked) ? picked : frames[0];

  useEffect(() => {
    const show = (event: Event) => player.current?.showAt(restTime(version.board, (event as CustomEvent<number>).detail));
    const play = () => player.current?.play();
    window.addEventListener("show-shot", show);
    window.addEventListener("play-film", play);
    return () => {
      window.removeEventListener("show-shot", show);
      window.removeEventListener("play-film", play);
    };
  }, [version.board]);

  return (
    <div className="grid gap-4">
      <div className="overflow-hidden rounded-xl border border-line">
        <Player ref={player} board={version.board} pictures={pictures} frame={frame} frames={frames} onFrame={setPicked} tall />
      </div>
      <div className="grid gap-3">
        <p>
          <span className="font-medium">{version.board.name}</span>, {Math.round(filmSeconds(version.board))} seconds in{" "}
          {styleName(version.board.style)}.
        </p>
        {files.length ? (
          <Downloads version={version} files={files} />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-base text-ink-2">This is a live preview. Render the film to download it.</p>
            <Button variant="secondary" size="m" data-tap="shutter" disabled={Boolean(work)} onClick={() => render()}>
              Render the film
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function BrandTab({ version, locked }: { version: Version; locked: boolean }) {
  const attachments = useStudio((s) => s.attachments);
  const screens = attachments.filter((a) => a.use === "product").flatMap((a) => a.pictures);
  if (version.board.engine) return <EngineBrand version={version} locked={locked} />;
  return <BrandFields board={version.board} screens={screens} locked={locked} onEdit={useStudio.getState().edit} />;
}

function StoryboardTab({ version, locked, onPick }: { version: Version; locked: boolean; onPick: (index: number) => void }) {
  const pictures = usePictures();
  const assets = useFilmAssets(version.board, pictures);
  const { edit } = useStudio.getState();
  return (
    <div className="-mx-4 -mt-4">
      <ShotList board={version.board} assets={assets} onEdit={locked ? undefined : edit} onPick={onPick} />
    </div>
  );
}

/** Opens only when there is something to show. */
export function PreviewPanel() {
  const panel = useStudio((s) => s.panel);
  const versions = useStudio((s) => s.versions);
  const messages = useStudio((s) => s.messages);
  const work = useStudio((s) => s.work);
  const { setPanel, restore } = useStudio.getState();
  const latest = versions.at(-1);
  const version = versions.find((v) => v.id === panel.versionId) ?? latest;
  if (!panel.open || !version) return null;

  const old = version.id !== latest?.id;
  const locked = old || Boolean(work);
  const done = messages.findLast((m) => m.body.type === "film" && m.body.versionId === version.id)?.body;

  return (
    <aside
      aria-label="Film"
      // On a laptop screen the panel takes less, so the chat and storyboard are not squeezed.
      className="fixed inset-0 z-40 flex flex-col bg-surface lg:static lg:z-auto lg:w-[40%] lg:max-w-[820px] lg:border-l lg:border-line xl:w-[46%]"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 pt-3">
        <Tabs id="film" label="Film" tabs={TABS} value={panel.tab} onChange={(tab) => setPanel({ tab })} />
        <div className="ml-auto flex items-center gap-1">
          <VersionMenu version={version} />
          <IconButton label="Close preview" onClick={() => setPanel({ open: false })}>
            <Close className="icon" aria-hidden />
          </IconButton>
        </div>
      </div>
      {old && (
        <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-ground px-3 py-2">
          <p className="text-base">
            You are looking at version {version.number}, from {humanDateInline(version.at)}.
          </p>
          <Button size="m" variant="secondary" disabled={Boolean(work)} onClick={() => restore(version.id)}>
            Restore
          </Button>
        </div>
      )}
      <div
        role="tabpanel"
        id="film-panel"
        aria-labelledby={`film-tab-${panel.tab}`}
        className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-8"
      >
        {panel.tab === "Preview" &&
          (version.board.engine ? (
            <EnginePreview key={version.id} version={version} files={done?.type === "film" ? done.files : []} />
          ) : (
            <PreviewTab key={version.id} version={version} files={done?.type === "film" ? done.files : []} />
          ))}
        {panel.tab === "Storyboard" && (
          <StoryboardTab
            version={version}
            locked={locked}
            onPick={(index) => {
              setPanel({ tab: "Preview" });
              // Wait for the player to mount before asking it to jump.
              window.setTimeout(() => window.dispatchEvent(new CustomEvent("show-shot", { detail: index })), 60);
            }}
          />
        )}
        {panel.tab === "Brand" && <BrandTab version={version} locked={locked} />}
      </div>
    </aside>
  );
}
