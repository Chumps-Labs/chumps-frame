"use client";

import { useEffect, useRef, useState } from "react";
import type { Attachment, Message } from "@/api/types";
import { Button, IconButton } from "@/ui/Button";
import { ago, humanDate } from "@/ui/dates";
import { GrowingText } from "@/ui/GrowingText";
import { Check, Copy, GitBranch, Pencil, Undo } from "@/ui/icons";
import { Popover } from "@/ui/Popover";
import { YourMessage } from "./messages";
import { useStudio } from "./store";

const SMALL = "size-9";

/** "5 minutes ago", kept up to date while it is recent. */
function When({ at }: { at: string }) {
  const [, again] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => again((n) => n + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <time dateTime={at} title={humanDate(at)} className="mr-1 text-[15px] text-ink-2">
      {ago(at)}
    </time>
  );
}

function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<"" | "done" | "failed">("");
  useEffect(() => {
    if (!state) return;
    const timer = window.setTimeout(() => setState(""), 1600);
    return () => window.clearTimeout(timer);
  }, [state]);
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setState("done"),
      () => setState("failed"),
    );
  return (
    <IconButton label={state === "done" ? "Copied" : state === "failed" ? "Could not copy" : "Copy prompt"} data-tap="snap" onClick={() => void copy()} className={SMALL}>
      {state === "done" ? <Check className="icon text-ok" aria-hidden /> : <Copy className="icon" aria-hidden />}
    </IconButton>
  );
}

function Editor({ message, text, files, more, onClose }: { message: Message; text: string; files: number; more: boolean; onClose: () => void }) {
  const [words, setWords] = useState(text);
  const field = useRef<HTMLTextAreaElement>(null);
  const working = useStudio((s) => Boolean(s.work));
  useEffect(() => {
    const el = field.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, []);
  const ready = Boolean(words.trim() || files) && !working;
  // Once it is sent this message is gone, and the editor with it.
  const send = () => ready && useStudio.getState().resend(message.id, words.trim());
  return (
    <div className="card">
      <GrowingText
        ref={field}
        value={words}
        maxLength={20_000}
        aria-label="Edit your prompt"
        onChange={(event) => setWords(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          } else if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            send();
          }
        }}
        className="scroll-thin max-h-[40vh] min-h-[60px] overflow-y-auto bg-transparent px-4 pt-3 pb-2 outline-none"
      />
      <div className="flex flex-wrap items-center gap-2 p-2">
        <p className="min-w-0 flex-1 basis-40 px-2 text-[15px] leading-snug text-ink-2">
          {[files ? `Sent with ${files === 1 ? "its attachment" : `its ${files} attachments`}.` : "", more ? "This replaces everything after it." : ""].filter(Boolean).join(" ")}
        </p>
        <Button variant="quiet" size="m" onClick={onClose}>
          Cancel
        </Button>
        <Button size="m" data-tap="snap" disabled={!ready} onClick={send}>
          Send
        </Button>
      </div>
    </div>
  );
}

/** Something the person asked for, and what can still be done with it. */
export function Prompt({ message, attachments, more }: { message: Message; attachments: Attachment[]; more: boolean }) {
  const [editing, setEditing] = useState(false);
  const working = useStudio((s) => Boolean(s.work));
  const { fork, rewind } = useStudio.getState();
  if (message.body.type !== "you") return null;
  const { text } = message.body;
  if (editing) return <Editor message={message} text={text} files={attachments.length} more={more} onClose={() => setEditing(false)} />;

  return (
    <div>
      <YourMessage text={text} attachments={attachments} />
      <div data-over-snow role="group" aria-label="This prompt" className="relative mt-1 ml-auto flex w-fit items-center">
        <When at={message.at} />
        <IconButton label="Fork: carry on from here in a new film" data-tap="cut" disabled={working} onClick={() => void fork(message.id)} className={SMALL}>
          <GitBranch className="icon" aria-hidden />
        </IconButton>
        <Popover
          label="Rewind to before this prompt"
          anchor="host"
          disabled={working}
          triggerClassName={`icon-btn ${SMALL}`}
          panelClassName="top-[calc(100%+4px)] right-0 w-72 p-3"
          trigger={<Undo className="icon" aria-hidden />}
        >
          {(close) => (
            <>
              <p className="leading-snug">Go back to before this prompt? Everything from here on is removed, and the prompt returns to the box below.</p>
              <p className="mt-1 text-[15px] leading-snug text-ink-2">To keep both, fork it first.</p>
              <div className="mt-3 flex justify-end gap-2">
                <Button variant="quiet" size="m" onClick={close}>
                  Cancel
                </Button>
                <Button
                  size="m"
                  data-tap="peel"
                  onClick={() => {
                    close();
                    rewind(message.id);
                  }}
                >
                  Rewind
                </Button>
              </div>
            </>
          )}
        </Popover>
        <IconButton label="Edit and send again" disabled={working} onClick={() => setEditing(true)} className={SMALL}>
          <Pencil className="icon" aria-hidden />
        </IconButton>
        {text && <CopyButton text={text} />}
      </div>
    </div>
  );
}
