"use client";

import { FRAME_COUNT } from "@/api/videoFrames";
import type { Use } from "@/api/types";
import { Brackets } from "@/ui/Brackets";
import { PixelButton } from "@/ui/Button";
import { Close, Images, LinkIcon, Video } from "@/ui/icons";
import { Segmented } from "@/ui/Segmented";
import type { DraftAttachment } from "./store";

const ICON = { link: LinkIcon, images: Images, video: Video };

const USES = [
  { value: "product", label: "My product" },
  { value: "look", label: "A look I like" },
] as const satisfies readonly { value: Use; label: string }[];

interface AttachmentsProps {
  items: DraftAttachment[];
  onChange: (id: string, next: { use?: Use; note?: string }) => void;
  onRemove: (id: string) => void;
  onRemovePicture: (id: string, pictureId: string) => void;
}

/** References waiting to be sent. Each one says whether it is the product or a look. */
export function Attachments({ items, onChange, onRemove, onRemovePicture }: AttachmentsProps) {
  if (!items.length) return null;
  return (
    <ul className="flex flex-wrap gap-3 px-4 pt-4">
      {items.map((item) => {
        const Icon = ICON[item.kind];
        return (
          <li key={item.id} className="brackets-host max-w-full rounded-lg border border-line py-2 pr-2 pl-3">
            <Brackets />
            <div className="flex items-start gap-2">
              <Icon className="icon mt-1" aria-hidden />
              <span className="min-w-0 flex-1 py-1 leading-snug font-medium">{item.name}</span>
              <PixelButton
                data-tap="cut"
                onClick={() => onRemove(item.id)}
                aria-label={`Remove ${item.name}`}
                className="grid size-8 flex-none place-items-center text-ink-2 hover:text-ink"
              >
                <Close className="icon" aria-hidden />
              </PixelButton>
            </div>

            {item.state === "reading" && (
              <p className="flex items-center gap-2 py-1 text-base text-ink-2">
                <span className="pixel-step" aria-hidden />
                {item.kind === "video" ? `Reading ${FRAME_COUNT} frames` : "Opening"}
              </p>
            )}
            {item.state === "failed" && <p className="max-w-[46ch] py-1 text-base text-bad">{item.problem}</p>}

            {item.state === "ready" && (
              <>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Segmented
                    label={`What is ${item.name}?`}
                    options={USES}
                    value={item.use}
                    onChange={(use) => onChange(item.id, { use })}
                  />
                  {item.use === "look" && (
                    <input
                      type="text"
                      value={item.note}
                      onChange={(event) => onChange(item.id, { note: event.target.value })}
                      placeholder="Describe what you like about it"
                      aria-label={`What you like about ${item.name}`}
                      className="min-h-9 w-64 max-w-full rounded-md border border-line px-3 text-base placeholder:text-ink-2"
                    />
                  )}
                </div>
                {item.pictures.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-2 pr-1">
                    {item.pictures.map((picture, i) => (
                      <li key={picture.id} className="relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={picture.data}
                          alt={item.kind === "video" ? `Frame ${i + 1}` : `Image ${i + 1}`}
                          className="aspect-video w-24 rounded-md border border-line object-cover"
                        />
                        <PixelButton
                          data-tap="cut"
                          onClick={() => onRemovePicture(item.id, picture.id)}
                          aria-label={item.kind === "video" ? `Remove frame ${i + 1}` : `Remove image ${i + 1}`}
                          className="absolute top-1 right-1 grid size-6 place-items-center text-white [--fill:var(--blue)] [--rest:var(--ink)]"
                        >
                          <Close className="size-[18px]" aria-hidden />
                        </PixelButton>
                      </li>
                    ))}
                  </ul>
                )}
                {item.kind === "video" && (
                  <p className="mt-2 max-w-[46ch] text-[15px] text-ink-2">
                    We read {FRAME_COUNT} frames from your video, not the sound.
                  </p>
                )}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
