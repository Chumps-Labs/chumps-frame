"use client";

import { tileArt } from "@/mascot/posters";
import { CUSTOM_STYLE_NAME, HOUSE_STYLES, styleName, type StyleId } from "@/presets/styles";
import { ChevronDown, Pencil } from "@/ui/icons";
import { Popover } from "@/ui/Popover";
import { moveRadio, StyleTile } from "@/ui/StyleTile";

const own = (
  <span className="grid size-full place-items-center">
    <span className="grid size-12 place-items-center rounded-lg border-2 border-ink">
      <Pencil className="icon" aria-hidden />
    </span>
  </span>
);

export function StyleGrid({ value, onChange }: { value: StyleId; onChange: (style: StyleId) => void }) {
  return (
    <div role="radiogroup" aria-label="Style" onKeyDown={moveRadio} className="grid grid-cols-4 gap-2 p-3">
      <StyleTile name={CUSTOM_STYLE_NAME} art={own} size="m" selected={value === "custom"} onSelect={() => onChange("custom")} />
      {HOUSE_STYLES.map((style) => (
        <StyleTile
          key={style.id}
          name={style.name}
          art={tileArt(style.id)}
          size="m"
          selected={value === style.id}
          onSelect={() => onChange(style.id)}
        />
      ))}
    </div>
  );
}

/** The style button in the composer. A style is never required. */
export function StylePicker({ value, onChange }: { value: StyleId; onChange: (style: StyleId) => void }) {
  return (
    <Popover
      label={`Style: ${styleName(value)}`}
      anchor="host"
      panelClassName="inset-x-0 bottom-[calc(100%+8px)] max-w-[460px]"
      triggerClassName="press inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-base font-medium hover:bg-ground"
      trigger={
        <>
          {value === "custom" ? (
            <Pencil className="icon" aria-hidden />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={tileArt(value)} alt="" width={232} height={232} className="size-7" />
          )}
          {styleName(value)}
          <ChevronDown className="icon" aria-hidden />
        </>
      }
    >
      {() => (
        <>
          <StyleGrid value={value} onChange={onChange} />
          <p className="px-4 pb-4 text-base text-ink-2">
            {value === "custom"
              ? "Your words and references decide how it looks."
              : "Your words still direct the film."}
          </p>
        </>
      )}
    </Popover>
  );
}
