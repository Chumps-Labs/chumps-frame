"use client";

import { useRef } from "react";
import type { Version } from "@/api/types";
import type { EngineBrand as Brand } from "@/api/studioTypes";
import { Button } from "@/ui/Button";
import { useStudio } from "./store";

const INPUT = "min-h-10 w-full rounded-lg border border-line bg-surface px-3 disabled:opacity-60";

const SWATCHES: [keyof Brand["colours"], string][] = [
  ["paper", "Light ground"],
  ["ink", "Words"],
  ["primary", "Main"],
  ["accent", "Accent"],
];

/** Name, colours and logo of a film the engine made. Changes redraw the storyboard; no AI is asked. */
export function EngineBrand({ version, locked }: { version: Version; locked: boolean }) {
  const syncing = useStudio((s) => s.syncing);
  const { edit, setLogo } = useStudio.getState();
  const picker = useRef<HTMLInputElement>(null);
  const engine = version.board.engine!;
  const brand = engine.brand;

  const colour = (key: keyof Brand["colours"], value: string) =>
    edit((b) => ({ ...b, engine: { ...b.engine!, brand: { ...b.engine!.brand, colours: { ...b.engine!.brand.colours, [key]: value } } } }));

  const upload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => void setLogo(String(reader.result));
    reader.readAsDataURL(file);
  };

  return (
    <div className="grid gap-6">
      <label className="grid content-start gap-1">
        <span className="font-medium">Name</span>
        <input
          className={INPUT}
          value={version.board.name}
          disabled={locked}
          maxLength={40}
          onChange={(event) => edit((b) => ({ ...b, name: event.target.value }))}
        />
        <span className="text-base text-ink-2">Shown on the end card.</span>
      </label>

      <fieldset disabled={locked} className="grid gap-2">
        <legend className="font-medium">Colours</legend>
        <div className="mt-1 flex flex-wrap gap-4">
          {SWATCHES.map(([key, label]) => (
            <label key={key} className="grid justify-items-start gap-1 text-base text-ink-2">
              <input
                type="color"
                value={brand.colours[key].toLowerCase()}
                onChange={(event) => colour(key, event.target.value)}
                className="h-12 w-16 cursor-pointer rounded-lg border border-line bg-surface p-1"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid justify-items-start gap-2">
        <h2 className="text-[17px] font-medium tracking-normal">Logo</h2>
        <p className="text-base text-ink-2">
          {brand.logo === "logo.svg" ? "A placeholder mark. Upload your own SVG or PNG." : "Used on the end card. An SVG rises in 3D."}
        </p>
        <input
          ref={picker}
          type="file"
          hidden
          accept="image/svg+xml,image/png"
          onChange={() => {
            const file = picker.current?.files?.[0];
            if (file) upload(file);
          }}
        />
        <Button variant="secondary" size="m" disabled={locked || syncing} onClick={() => picker.current?.click()}>
          {syncing ? "Redrawing…" : "Upload a logo"}
        </Button>
      </div>
    </div>
  );
}
