"use client";

import { useEffect, useMemo, useRef } from "react";
import type { FileInfo, Message, Step, Version } from "@/api/types";
import { useFilmAssets } from "@/film/assets";
import { Still } from "@/film/Still";
import { filmSeconds } from "@/film/timing";
import { Button } from "@/ui/Button";
import { SquareFill } from "@/ui/SquareFill";
import { Card } from "@/ui/Card";
import { humanDate } from "@/ui/dates";
import { Download, WarningDiamond } from "@/ui/icons";
import { renderEstimate } from "./estimates";
import { LabMessage, ProgressLines } from "./messages";
import { Prompt } from "./Prompt";
import { RunProgress } from "./RunProgress";
import { ShotList } from "./ShotList";
import { fileKey, framesOf, useStudio } from "./store";

/** Pictures by id, for the film engine. */
export function usePictures(): Record<string, string> {
  const attachments = useStudio((s) => s.attachments);
  return useMemo(() => Object.fromEntries(attachments.flatMap((a) => a.pictures.map((p) => [p.id, p.data]))), [attachments]);
}

const fileName = (version: Version, file: FileInfo) => {
  const name = version.board.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "film";
  return `${name}-${file.frame.replace(":", "x")}-v${version.number}.${file.extension}`;
};

const megabytes = (bytes: number) => `${(bytes / 1_048_576).toFixed(1)} MB`;

/** One download button per finished file. */
export function Downloads({ version, files }: { version: Version; files: FileInfo[] }) {
  const urls = useStudio((s) => s.files);
  const here = files.filter((file) => urls[fileKey(version.id, file.frame)]);
  if (!here.length) return <p className="text-base text-ink-2">This file was made in another browser. Render the film again to download it here.</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {here.map((file) => (
        <a
          key={file.frame}
          href={urls[fileKey(version.id, file.frame)]}
          download={fileName(version, file)}
          className="btn btn-primary pixel-btn press"
          data-size="m"
          data-tap="snap"
        >
          <SquareFill />
          <Download className="icon" aria-hidden />
          {here.length > 1 ? `Download ${file.frame}` : "Download"}
          <span className="font-normal tabular-nums">{megabytes(file.bytes)}</span>
        </a>
      ))}
    </div>
  );
}

function StoryboardBlock({ version, current }: { version: Version; current: boolean }) {
  const { edit, render, restore, setPanel } = useStudio.getState();
  const work = useStudio((s) => s.work);
  const pictures = usePictures();
  const assets = useFilmAssets(version.board, pictures);

  if (!current) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-ink-2">
        Version {version.number}, {humanDate(version.at)}
        <Button variant="quiet" size="m" disabled={Boolean(work)} onClick={() => restore(version.id)}>
          Restore
        </Button>
      </div>
    );
  }
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-3">
        <h2 className="text-lg tracking-[-0.02em]">Storyboard</h2>
        <span className="text-base text-ink-2">
          Version {version.number}, {Math.round(filmSeconds(version.board))} seconds
        </span>
      </div>
      <ShotList
        board={version.board}
        assets={assets}
        onEdit={work ? undefined : edit}
        onPick={(index) => {
          setPanel({ open: true, tab: "Preview", versionId: null });
          window.dispatchEvent(new CustomEvent("show-shot", { detail: index }));
        }}
      />
      <div className="flex flex-wrap items-center gap-3 border-t border-line p-4">
        {version.rendered ? (
          <p className="text-base text-ink-2">This version is rendered. Change any line to start a new one.</p>
        ) : (
          <>
            <Button data-tap="shutter" onClick={() => render()} disabled={Boolean(work) || !version.board.shots.length}>
              Render the film
            </Button>
            {version.board.engine && (
              <>
                <Button variant="quiet" size="m" onClick={() => render(true)} disabled={Boolean(work)}>
                  Quick draft
                </Button>
                <RenderTime version={version} />
              </>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

function FilmBlock({ version, files }: { version: Version; files: FileInfo[] }) {
  const { setPanel } = useStudio.getState();
  const pictures = usePictures();
  const assets = useFilmAssets(version.board, pictures);
  return (
    <Card className="overflow-hidden">
      <Still board={version.board} index={version.board.shots.length - 1} assets={assets} />
      <div className="grid gap-3 p-4">
        <p>
          <span className="font-medium">Your film is ready.</span> Version {version.number}, {Math.round(filmSeconds(version.board))} seconds.
        </p>
        <div className="flex flex-wrap gap-2">
          <Downloads version={version} files={files} />
          <Button
            variant="secondary"
            size="m"
            onClick={() => {
              setPanel({ open: true, tab: "Preview", versionId: version.id });
              window.dispatchEvent(new CustomEvent("play-film"));
            }}
          >
            Watch it
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** A finished run as a short list; a running one with its bar and time left. */
function Progress({ id, steps }: { id: string; steps: Step[] }) {
  const live = useStudio((s) => (s.live?.messageId === id ? s.live : null));
  return live ? <RunProgress live={live} /> : <ProgressLines steps={steps} />;
}

/** How long the render will take, under its buttons. */
function RenderTime({ version }: { version: Version }) {
  const studio = useStudio((s) => s.studio);
  const format = useStudio((s) => s.film?.format ?? "16:9");
  return <p className="w-full text-base text-ink-2">{renderEstimate(studio, filmSeconds(version.board), framesOf(format).length)}</p>;
}

function Body({ message, last, currentBoard }: { message: Message; last: boolean; currentBoard: boolean }) {
  const { body } = message;
  const versions = useStudio((s) => s.versions);
  const attachments = useStudio((s) => s.attachments);
  const working = useStudio((s) => Boolean(s.work));
  const { retry } = useStudio.getState();

  switch (body.type) {
    case "you":
      return <Prompt message={message} attachments={attachments.filter((a) => body.attachmentIds.includes(a.id))} more={!last} />;
    case "say":
      return (
        <LabMessage>
          <p className="whitespace-pre-wrap">{body.text}</p>
        </LabMessage>
      );
    case "progress":
      return (
        <LabMessage working={last && working}>
          <Progress id={message.id} steps={body.steps} />
        </LabMessage>
      );
    case "storyboard": {
      // The newest storyboard message always shows the newest version, so hand edits keep their place.
      const version = currentBoard ? versions.at(-1) : versions.find((v) => v.id === body.versionId);
      return version ? (
        <div className="@xl:pl-11">
          <StoryboardBlock version={version} current={currentBoard} />
        </div>
      ) : null;
    }
    case "film": {
      const version = versions.find((v) => v.id === body.versionId);
      return version ? (
        <div className="@xl:pl-11">
          <FilmBlock version={version} files={body.files} />
        </div>
      ) : null;
    }
    case "failed":
      return (
        <LabMessage>
          <div role="alert" className="grid justify-items-start gap-3">
            <p className="flex items-start gap-2">
              <WarningDiamond className="icon text-bad" aria-hidden />
              {body.text}
            </p>
            {last && (
              <Button variant="secondary" size="m" disabled={working} onClick={() => retry(body.retry)}>
                Retry
              </Button>
            )}
          </div>
        </LabMessage>
      );
  }
}

export function Thread() {
  const messages = useStudio((s) => s.messages);
  const bottom = useRef<HTMLDivElement>(null);
  const newestBoard = messages.findLast((m) => m.body.type === "storyboard")?.id;

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  return (
    <div role="log" aria-label="Conversation" className="scroll-thin @container min-h-0 flex-1 overflow-y-auto">
      <ol className="mx-auto grid max-w-[760px] gap-6 px-4 pt-4 pb-6">
        {messages.map((message, i) => (
          <li key={message.id}>
            <Body message={message} last={i === messages.length - 1} currentBoard={message.id === newestBoard} />
          </li>
        ))}
      </ol>
      <div ref={bottom} />
    </div>
  );
}
