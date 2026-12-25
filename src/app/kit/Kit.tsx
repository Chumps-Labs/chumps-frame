"use client";

import { useState, type ReactNode } from "react";
import { AppIcon } from "@/mascot/AppIcon";
import { STICKER, tileArt } from "@/mascot/posters";
import { WatchingSticker } from "@/mascot/WatchingSticker";
import { HOUSE_STYLES, type HouseStyleId } from "@/presets/styles";
import { Brackets } from "@/ui/Brackets";
import { Button, IconButton } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { Chip } from "@/ui/Chip";
import { ArrowUpRight, Download, LinkIcon, Play, Settings2 } from "@/ui/icons";
import { Keycap } from "@/ui/Keycap";
import { LetterRoll } from "@/ui/LetterRoll";
import { Segmented } from "@/ui/Segmented";
import { Sticker } from "@/ui/Sticker";
import { moveRadio, StyleTile } from "@/ui/StyleTile";
import { TracingLine } from "@/ui/TracingLine";

const TOKENS = [
  ["--ground", "Page"],
  ["--surface", "Card"],
  ["--ink", "Text, nav button, footer"],
  ["--ink-2", "Secondary text"],
  ["--line", "Dividers"],
  ["--blue", "Primary, selection, focus"],
] as const;

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-line py-8 md:grid-cols-[200px_minmax(0,1fr)]">
      <h2 className="text-xl tracking-[-0.02em]">{title}</h2>
      <div className="flex flex-wrap items-center gap-4">{children}</div>
    </section>
  );
}

export function Kit() {
  const [style, setStyle] = useState<HouseStyleId>("sew");
  const [format, setFormat] = useState<"16:9" | "9:16" | "both">("16:9");
  const [chip, setChip] = useState(true);
  const [working, setWorking] = useState(false);

  return (
    <main id="main" className="mx-auto w-full max-w-[1120px] px-4 py-16 sm:px-8">
      <h1 className="section-title mb-10">Kit</h1>
      <Row title="Colour">
        {TOKENS.map(([token, use]) => (
          <div key={token} className="w-40">
            <div className="h-16 rounded-lg border border-line" style={{ background: `var(${token})` }} />
            <p className="mt-2 font-mono text-[15px]">{token}</p>
            <p className="text-base text-ink-2">{use}</p>
          </div>
        ))}
      </Row>
      <Row title="Type">
        <div className="grid gap-3">
          <p className="headline font-bold">Launch films</p>
          <p className="max-w-[56ch]">Geist 400 and 500 for text, at 16 to 18 px. Long names wrap and are never cut off.</p>
          <p className="font-mono text-[15px]">pnpm mgs check examples/tallyport</p>
          <p className="pixel text-[16px]">Rendering 40%</p>
        </div>
      </Row>
      <Row title="App icon">
        <AppIcon size={96} />
        <AppIcon size={48} working />
        <AppIcon size={28} />
      </Row>
      <Row title="Buttons">
        <Button>Render the film</Button>
        <Button variant="secondary">
          <Play className="icon -ml-1" aria-hidden />
          Watch the film
        </Button>
        <Button variant="ink" size="m">
          Start a film
          <ArrowUpRight className="-mr-1 size-5" aria-hidden />
        </Button>
        <Button variant="quiet" size="m">
          Restore
        </Button>
        <Button disabled>Send</Button>
        <IconButton label="Settings">
          <Settings2 className="icon" aria-hidden />
        </IconButton>
        <IconButton label="Download">
          <Download className="icon" aria-hidden />
        </IconButton>
        <a href="#main" className="font-medium">
          <LetterRoll>Letter roll</LetterRoll>
        </a>
      </Row>
      <Row title="Keycaps">
        <Keycap label="Enter" match="Enter" />
        <Keycap label="Shift" match="Shift" />
        <Keycap label="/" match="/" />
        <Keycap label="Esc" match="Escape" />
      </Row>
      <Row title="Chip">
        {chip ? (
          <Chip lead={<LinkIcon className="icon" aria-hidden />} onRemove={() => setChip(false)} removeLabel="Remove tallyport.example">
            tallyport.example
          </Chip>
        ) : (
          <Button variant="quiet" size="m" onClick={() => setChip(true)}>
            Put it back
          </Button>
        )}
        <Segmented
          label="Format"
          value={format}
          onChange={setFormat}
          options={[
            { value: "16:9", label: "16:9" },
            { value: "9:16", label: "9:16" },
            { value: "both", label: "Both" },
          ]}
        />
      </Row>
      <Row title="Card and line">
        <Card className="relative w-full max-w-[420px] p-4">
          <TracingLine working={working} />
          <label className="grid gap-2">
            Focus this field, or set it working.
            <input className="min-h-10 rounded-lg border border-line px-3 outline-none" placeholder="Describe your film" />
          </label>
          <Button variant="quiet" size="m" className="mt-2" onClick={() => setWorking((w) => !w)}>
            {working ? "Stop" : "Set it working"}
          </Button>
        </Card>
        <button type="button" className="brackets-host rounded-lg px-6 py-5">
          <Brackets />
          Hover for brackets
        </button>
      </Row>
      <Row title="Style tiles">
        <div role="radiogroup" aria-label="Style" onKeyDown={moveRadio} className="grid w-full grid-cols-3 sm:grid-cols-6">
          {HOUSE_STYLES.map((s) => (
            <StyleTile key={s.id} name={s.name} art={tileArt(s.id)} selected={style === s.id} onSelect={() => setStyle(s.id)} />
          ))}
        </div>
      </Row>
      <Row title="Stickers">
        <Sticker src={STICKER.print} width={176} tilt={5} peel />
        <WatchingSticker width={176} peel />
        <WatchingSticker width={176} peel sleeps />
      </Row>
    </main>
  );
}
