"use client";

import { tileArt } from "@/mascot/posters";
import { CUSTOM_STYLE_NAME, HOUSE_STYLES, MEDIA, styleName, type PickedStyleId, type StyleId } from "@/presets/styles";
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

const GROUPS: { name: string; styles: { id: PickedStyleId; name: string }[] }[] = [{ name: "House styles", styles: HOUSE_STYLES }, ...MEDIA];

export function StyleGrid({ value, onChange }: { value: StyleId; onChange: (style: StyleId) => void }) {
  return (
    <div role="radiogroup" aria-label="Style" onKeyDown={moveRadio} className="max-h-[clamp(10rem,calc(100dvh-25rem),520px)] overflow-x-hidden overflow-y-auto p-3">
      {GROUPS.map((group, i) => (
        <section key={group.name} aria-label={group.name}>
          <h3 className={`px-1 pb-1 text-base text-ink-2 ${i ? "pt-4" : ""}`}>{group.name}</h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-1">
            {i === 0 && <StyleTile name={CUSTOM_STYLE_NAME} art={own} size="m" selected={value === "custom"} onSelect={() => onChange("custom")} />}
            {group.styles.map((style) => (
              <StyleTile key={style.id} name={style.name} art={tileArt(style.id)} size="m" selected={value === style.id} onSelect={() => onChange(style.id)} />
            ))}
          </div>
        </section>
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
      panelClassName="inset-x-0 bottom-[calc(100%+8px)] max-w-[600px]"
      triggerClassName="inline-flex min-h-10 items-center gap-2 px-2 text-base font-medium"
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
              : value === "town"
                ? "A told story with a turn at the end. Say what is strange about the town."
                : "Your words still direct the film."}
          </p>
        </>
      )}
    </Popover>
  );
}
