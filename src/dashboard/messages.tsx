"use client";

import type { ReactNode } from "react";
import type { Attachment, Step } from "@/api/types";
import { AppIcon } from "@/mascot/AppIcon";
import { Check, Close, Images, LinkIcon, Video } from "@/ui/icons";

/** The pieces of a conversation. The landing page uses the same ones. */

const ICON = { link: LinkIcon, images: Images, video: Video };

export function YourMessage({ text, attachments }: { text: string; attachments: Pick<Attachment, "id" | "kind" | "name" | "use" | "note">[] }) {
  return (
    <div data-over-snow className="ml-auto w-fit max-w-[88%] rounded-xl bg-line/45 px-4 py-3">
      {text && <p className="whitespace-pre-wrap">{text}</p>}
      {attachments.length > 0 && (
        <ul className={text ? "mt-2 grid gap-1" : "grid gap-1"}>
          {attachments.map((item) => {
            const Icon = ICON[item.kind];
            return (
              <li key={item.id} className="flex items-start gap-2">
                <Icon className="icon" aria-hidden />
                <span className="min-w-0">
                  {item.name}
                  <span className="text-ink-2">{item.use === "look" ? `, ${item.note || "a look I like"}` : ", my product"}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Anything the lab says, with the app icon beside it. */
export function LabMessage({ children, working = false }: { children: ReactNode; working?: boolean }) {
  return (
    <div data-over-snow className="flex items-start gap-3">
      <AppIcon size={32} working={working} className="-mt-0.5" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function ProgressLines({ steps }: { steps: Step[] }) {
  return (
    <ul className="grid gap-1">
      {steps.map((step) => (
        <li key={step.label} className={`flex items-center gap-2 ${step.state === "waiting" ? "text-ink-2" : ""}`}>
          {step.state === "done" ? (
            <Check className="icon text-ok" aria-label="Done" />
          ) : step.state === "failed" ? (
            <Close className="icon text-bad" aria-label="Did not work" />
          ) : (
            <span className="grid size-6 flex-none place-items-center" aria-hidden>
              {step.state === "working" ? <span className="pixel-step" /> : <span className="size-2.5 border border-ink-2" />}
            </span>
          )}
          {step.label}
        </li>
      ))}
    </ul>
  );
}
