"use client";

import type { ReactNode } from "react";
import { Dialog } from "@/ui/Dialog";
import { Keycap } from "@/ui/Keycap";
import { usePreferences } from "@/ui/preferences";
import { Segmented } from "@/ui/Segmented";
import { tap } from "@/ui/sound";
import { AiSettings } from "./AiSettings";
import { FORMATS } from "./Composer";
import { useStudio } from "./store";
import { StyleGrid } from "./StylePicker";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3 border-t border-line px-6 py-5">
      <h3 className="text-lg tracking-[-0.02em]">{title}</h3>
      {children}
    </section>
  );
}

const KEYS: { keys: [string, string][]; does: string }[] = [
  { keys: [["Enter", "Enter"]], does: "Send" },
  { keys: [["Shift", "Shift"], ["Enter", "Enter"]], does: "New line" },
  { keys: [["/", "/"]], does: "Go to the message box" },
  { keys: [["Ctrl", "Control"], ["B", "b"]], does: "Show or hide the sidebar" },
  { keys: [["Ctrl", "Control"], ["K", "k"]], does: "Search your films" },
  { keys: [["F2", "F2"]], does: "Rename the film or project you are on" },
  { keys: [["Esc", "Escape"]], does: "Close" },
];

export function Settings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { sound, taps, style, format, set } = usePreferences();
  const film = useStudio((s) => s.film);
  const { setDraft } = useStudio.getState();

  return (
    <Dialog open={open} onClose={onClose} title="Settings" className="max-w-[560px]">
      <Group title="Film">
        <p className="text-base text-ink-2">New films start with these.</p>
        <div className="-mx-3">
          <StyleGrid
            value={style}
            onChange={(next) => {
              set({ style: next });
              if (!film) setDraft({ style: next });
            }}
          />
        </div>
        <Segmented
          label="Default format"
          options={FORMATS}
          value={format}
          onChange={(next) => {
            set({ format: next });
            if (!film) setDraft({ format: next });
          }}
        />
      </Group>
      <Group title="Sound">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-[36ch] text-base text-ink-2">Film sound in previews. Files always have sound.</p>
          <Segmented
            label="Sound"
            options={[
              { value: "off", label: "Off" },
              { value: "on", label: "On" },
            ]}
            value={sound ? "on" : "off"}
            onChange={(next) => set({ sound: next === "on" })}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-[36ch] text-base text-ink-2">Clicks when you tap, and a small buzz on phones that can.</p>
          <Segmented
            label="Tap feedback"
            options={[
              { value: "off", label: "Off" },
              { value: "on", label: "On" },
            ]}
            value={taps ? "on" : "off"}
            onChange={(next) => {
              set({ taps: next === "on" });
              tap("snap");
            }}
          />
        </div>
      </Group>
      <Group title="Keyboard">
        <dl className="grid gap-2">
          {KEYS.map(({ keys, does }) => (
            <div key={does} className="flex items-center gap-3">
              <dt className="flex w-32 gap-1">
                {keys.map(([label, match]) => (
                  <Keycap key={label} label={label} match={match} />
                ))}
              </dt>
              <dd>{does}</dd>
            </div>
          ))}
        </dl>
      </Group>
      <Group title="AI">
        <AiSettings />
        <p className="text-base text-ink-2">Your films are saved on this computer, under a random id kept in this browser. There is no sign-in yet.</p>
      </Group>
    </Dialog>
  );
}
