"use client";

import type { PictureRef } from "@/api/types";
import { DEFAULT_LOOK } from "@/film/kits";
import type { Look, Storyboard } from "@/film/types";
import { styleName } from "@/presets/styles";
import { Button } from "@/ui/Button";
import { GrowingText } from "@/ui/GrowingText";

const INPUT = "min-h-10 w-full rounded-lg border border-line bg-surface px-3 disabled:opacity-60";

const SWATCHES: [keyof Pick<Look, "ground" | "ink" | "accent" | "second">, string][] = [
  ["ground", "Ground"],
  ["ink", "Words"],
  ["accent", "Accent"],
  ["second", "Second"],
];

interface BrandFieldsProps {
  board: Storyboard;
  screens: PictureRef[];
  locked: boolean;
  onEdit: (change: (board: Storyboard) => Storyboard) => void;
}

/** Name, link, colours, screens and notes of one film. */
export function BrandFields({ board, screens, locked, onEdit: edit }: BrandFieldsProps) {
  const look = board.look ?? DEFAULT_LOOK;

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 @md:grid-cols-2">
        <label className="grid content-start gap-1">
          <span className="font-medium">Name</span>
          <input
            className={INPUT}
            value={board.name}
            disabled={locked}
            maxLength={80}
            onChange={(event) => {
              const name = event.target.value;
              edit((b) => ({
                ...b,
                name,
                shots: b.name.length > 1 ? b.shots.map((shot) => ({ ...shot, text: shot.text.split(b.name).join(name) })) : b.shots,
              }));
            }}
          />
        </label>
        <label className="grid content-start gap-1">
          <span className="font-medium">Link</span>
          <input
            className={INPUT}
            value={board.link ?? ""}
            disabled={locked}
            maxLength={200}
            placeholder="yourproduct.com"
            onChange={(event) => edit((b) => ({ ...b, link: event.target.value || undefined }))}
          />
        </label>
      </div>

      <fieldset disabled={locked} className="grid gap-2">
        <legend className="font-medium">Colours</legend>
        <div className="mt-1 flex flex-wrap gap-4">
          {board.style === "custom" ? (
            SWATCHES.map(([key, label]) => (
              <label key={key} className="grid justify-items-start gap-1 text-base text-ink-2">
                <input
                  type="color"
                  value={key === "accent" ? (board.accent ?? look.accent) : look[key]}
                  onChange={(event) => edit((b) => ({ ...b, accent: undefined, look: { ...look, [key]: event.target.value } }))}
                  className="h-12 w-16 cursor-pointer rounded-lg border border-line bg-surface p-1"
                />
                {label}
              </label>
            ))
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid justify-items-start gap-1 text-base text-ink-2">
                <input
                  type="color"
                  value={board.accent ?? "#3459e8"}
                  onChange={(event) => edit((b) => ({ ...b, accent: event.target.value }))}
                  className="h-12 w-16 cursor-pointer rounded-lg border border-line bg-surface p-1"
                />
                Accent
              </label>
              {board.accent && (
                <Button variant="quiet" size="m" onClick={() => edit((b) => ({ ...b, accent: undefined }))}>
                  Use {styleName(board.style)} colours
                </Button>
              )}
            </div>
          )}
        </div>
      </fieldset>

      <div>
        <h2 className="text-[17px] font-medium tracking-normal">Screens</h2>
        {screens.length ? (
          <ul className="mt-2 grid grid-cols-2 gap-3 @md:grid-cols-3">
            {screens.map((picture, i) => (
              <li key={picture.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={picture.data} alt={`Screen ${i + 1}`} className="aspect-video w-full rounded-lg border border-line object-cover" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-base text-ink-2">Nothing yet. Add a link or images in the message box and they appear here.</p>
        )}
      </div>

      <label className="grid gap-1">
        <span className="font-medium">Style notes</span>
        <GrowingText
          value={board.notes}
          disabled={locked}
          onChange={(event) => edit((b) => ({ ...b, notes: event.target.value.slice(0, 3900) }))}
          className={`${INPUT} overflow-hidden py-2 font-mono text-[15px] leading-relaxed`}
        />
        <span className="text-base text-ink-2">Kept with the film as direction.md.</span>
      </label>
    </div>
  );
}
