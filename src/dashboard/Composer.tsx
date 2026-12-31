"use client";

import Link from "next/link";
import { useRef, useState, type Ref } from "react";
import { findLinks } from "@/api/mock/words";
import type { AiId, AiProvider } from "@/api/studioTypes";
import type { Use } from "@/api/types";
import type { Format, StyleId } from "@/presets/styles";
import { Button, PixelButton } from "@/ui/Button";
import { GrowingText } from "@/ui/GrowingText";
import { Images, LinkIcon, Plus, Video } from "@/ui/icons";
import { Keycap } from "@/ui/Keycap";
import { Popover } from "@/ui/Popover";
import { Segmented } from "@/ui/Segmented";
import { TracingLine } from "@/ui/TracingLine";
import { AiPicker, type LocalFilm } from "./AiPicker";
import { Attachments } from "./Attachments";
import type { DraftAttachment } from "./store";
import { StylePicker } from "./StylePicker";

export const FORMATS = [
  { value: "16:9", label: "16:9" },
  { value: "9:16", label: "9:16" },
  { value: "both", label: "Both" },
] as const satisfies readonly { value: Format; label: string }[];

interface ComposerProps {
  text: string;
  onText: (text: string) => void;
  style: StyleId;
  onStyle: (style: StyleId) => void;
  format: Format;
  onFormat: (format: Format) => void;
  attachments: DraftAttachment[];
  onAttachment: (id: string, next: { use?: Use; note?: string }) => void;
  onRemove: (id: string) => void;
  onRemovePicture: (id: string, pictureId: string) => void;
  onFiles: (files: File[]) => void;
  onLink: (link: string) => void;
  notice?: string;
  working: boolean;
  onSend: () => void;
  onStop: () => void;
  /** After the first film the field asks for changes instead. */
  following?: boolean;
  hint?: boolean;
  /** For the example on the landing page: everything is set, and only Send can be pressed. */
  sendOnly?: boolean;
  inputRef?: Ref<HTMLTextAreaElement>;
  /** Who plans the film. Left out on the landing page. */
  ai?: AiId | "";
  providers?: AiProvider[];
  onAi?: (ai: AiId) => void;
  /** Another film that the AI on this computer is making now. */
  busy?: LocalFilm;
  /** How long the next step usually takes, in words. */
  estimate?: string;
}

const ITEM = "flex min-h-11 w-full items-center gap-3 px-3 text-left font-medium";

function AddMenu({ onFiles, onLink }: Pick<ComposerProps, "onFiles" | "onLink">) {
  const [asking, setAsking] = useState(false);
  const [link, setLink] = useState("");
  const images = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLInputElement>(null);

  const pick = (input: HTMLInputElement | null) => {
    if (!input?.files?.length) return;
    onFiles([...input.files]);
    input.value = "";
  };

  return (
    <>
      <input ref={video} type="file" hidden accept="video/mp4,video/webm,video/quicktime,.mov" onChange={() => pick(video.current)} />
      <input ref={images} type="file" hidden multiple accept="image/*" onChange={() => pick(images.current)} />
      <Popover
        label="Add a reference"
        anchor="host"
        panelClassName="bottom-[calc(100%+8px)] left-0 w-[300px] max-w-full p-2"
        triggerClassName="icon-btn"
        trigger={<Plus className="icon" aria-hidden />}
      >
        {(close) =>
          asking ? (
            <form
              className="grid gap-2 p-1"
              onSubmit={(event) => {
                event.preventDefault();
                if (!link.trim()) return;
                onLink(link);
                setLink("");
                setAsking(false);
                close();
              }}
            >
              <label htmlFor="add-link" className="font-medium">
                Web address
              </label>
              <input
                id="add-link"
                type="text"
                inputMode="url"
                autoFocus
                autoComplete="off"
                value={link}
                onChange={(event) => setLink(event.target.value)}
                placeholder="yourproduct.com"
                className="min-h-10 w-full rounded-lg border border-line px-3 placeholder:text-ink-2"
              />
              <div className="flex gap-2">
                <Button type="submit" size="m" disabled={!link.trim()}>
                  Add
                </Button>
                <Button variant="quiet" size="m" onClick={() => setAsking(false)}>
                  Back
                </Button>
              </div>
            </form>
          ) : (
            <>
              <PixelButton className={ITEM} onClick={() => setAsking(true)}>
                <LinkIcon className="icon" aria-hidden />
                Add a link
              </PixelButton>
              <PixelButton
                className={ITEM}
                onClick={() => {
                  close();
                  video.current?.click();
                }}
              >
                <Video className="icon" aria-hidden />
                Upload a video
              </PixelButton>
              <PixelButton
                className={ITEM}
                onClick={() => {
                  close();
                  images.current?.click();
                }}
              >
                <Images className="icon" aria-hidden />
                Upload images
              </PixelButton>
            </>
          )
        }
      </Popover>
    </>
  );
}

/** One box: words, references, style, format, send. */
export function Composer({
  text,
  onText,
  style,
  onStyle,
  format,
  onFormat,
  attachments,
  onAttachment,
  onRemove,
  onRemovePicture,
  onFiles,
  onLink,
  notice,
  working,
  onSend,
  onStop,
  following,
  hint,
  sendOnly,
  inputRef,
  ai = "",
  providers = [],
  onAi,
  busy,
  estimate,
}: ComposerProps) {
  const reading = attachments.some((a) => a.state === "reading");
  const planner = providers.find((p) => p.id === ai);
  // An AI on this computer makes one film at a time; every other AI can be asked meanwhile.
  const blocked = !working && planner?.local ? busy : undefined;
  const ready = !blocked && (Boolean(text.trim()) || attachments.some((a) => a.state === "ready"));

  return (
    <div>
      <div className="card relative">
        <TracingLine working={working} />
        <div inert={sendOnly}>
          <Attachments
            items={attachments}
            onChange={onAttachment}
            onRemove={onRemove}
            onRemovePicture={onRemovePicture}
          />
          <GrowingText
            ref={inputRef}
            value={text}
            onChange={(event) => onText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              if (!working && !reading && ready) onSend();
            }}
            onPaste={(event) => {
              if (event.clipboardData.files.length) return;
              const pasted = event.clipboardData.getData("text").trim();
              const [link] = findLinks(pasted);
              if (link && link === pasted && !text.trim()) {
                event.preventDefault();
                onLink(pasted);
              }
            }}
            enterKeyHint="send"
            aria-label={following ? "Ask for a change" : "Describe your film"}
            placeholder={following ? "Ask for a change" : "Describe your film, or paste your product’s link"}
            className="scroll-thin max-h-[38vh] min-h-[60px] overflow-y-auto bg-transparent px-4 pt-4 pb-2 text-[17px] outline-none placeholder:text-ink-2"
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2 p-2">
          <div inert={sendOnly} className="contents">
            <AddMenu onFiles={onFiles} onLink={onLink} />
            <StylePicker value={style} onChange={onStyle} />
            <Segmented label="Format" options={FORMATS} value={format} onChange={onFormat} />
            {onAi && <AiPicker value={ai} providers={providers} busy={busy} onChange={onAi} />}
          </div>
          <div className="ml-auto flex items-center gap-2">
            {sendOnly && (
              <span aria-hidden className={`note pointer-events-none flex items-center gap-1.5 ${ready ? "" : "invisible"}`}>
                <span className="-rotate-3">press send</span>
                <svg viewBox="0 0 44 24" className="h-5 w-9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 9c12 7 24 8 37 4" />
                  <path d="M31 6c3 3 6 5 9 7-3 3-6 5-8 8" />
                </svg>
              </span>
            )}
            {working ? (
              <Button variant="ink" size="m" data-tap="cut" onClick={onStop}>
                Stop
              </Button>
            ) : (
              <Button size="m" data-tap="snap" onClick={onSend} disabled={!ready || reading}>
                Send
              </Button>
            )}
          </div>
        </div>
      </div>
      <div className="mt-2 flex min-h-6 flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[15px] text-ink-2">
        {blocked ? (
          <p role="status">
            <span className="font-medium text-ink">{planner!.name}</span> is making{" "}
            <Link href={`/films/${blocked.film}`} className="font-medium text-ink underline">
              {blocked.name}
            </Link>
            , {blocked.percent}% done. It makes one film at a time, so wait for it, or pick an AI plan for this one.
          </p>
        ) : notice ? (
          <p role="alert" className="text-bad">
            {notice}
          </p>
        ) : (
          hint && (
            <p className="flex flex-wrap items-center gap-2 pointer-coarse:hidden">
              <Keycap label="Enter" match="Enter" /> sends
              <span className="ml-2 inline-flex gap-1">
                <Keycap label="Shift" match="Shift" />
                <Keycap label="Enter" match="Enter" />
              </span>
              adds a line
            </p>
          )
        )}
        {!notice && !blocked && estimate && <p className="ml-auto">{estimate}</p>}
      </div>
    </div>
  );
}
