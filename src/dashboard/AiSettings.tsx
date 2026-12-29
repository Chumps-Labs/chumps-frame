"use client";

import { useEffect, useState } from "react";
import { readAiSettings, saveAiSettings } from "@/api/studioClient";
import type { AiSettings as Saved } from "@/api/studioTypes";
import { Button } from "@/ui/Button";
import { Segmented } from "@/ui/Segmented";
import { Dot } from "./AiPicker";
import { useStudio } from "./store";

const INPUT = "min-h-10 w-full rounded-lg border border-line bg-surface px-3 placeholder:text-ink-2";

/** Who can plan films, and how to add an API key. The key is stored on this computer and never sent to the browser. */
export function AiSettings() {
  const studio = useStudio((s) => s.studio);
  const { refreshStudio } = useStudio.getState();
  const [saved, setSaved] = useState<Saved>();
  const [url, setUrl] = useState("");
  const [model, setModel] = useState("");
  const [key, setKey] = useState("");
  const [said, setSaid] = useState("");

  useEffect(() => {
    readAiSettings().then(
      (s) => {
        setSaved(s);
        setUrl(s.api.url);
        setModel(s.api.model);
      },
      () => setSaid("Settings could not be read."),
    );
  }, []);

  const save = async (next: Parameters<typeof saveAiSettings>[0]) => {
    try {
      setSaved(await saveAiSettings(next));
      setKey("");
      setSaid("Saved.");
      refreshStudio(true);
    } catch (error) {
      setSaid((error as Error).message);
    }
  };

  return (
    <>
      <p className="text-base">
        {studio?.engine ? "Chumps Motion is running: films are planned, checked and rendered by the engine." : "Chumps Motion is not running. Start it with npm run local."}
      </p>
      <ul className="grid gap-2">
        {studio?.providers.map((p) => (
          <li key={p.id} className="flex items-start gap-3">
            <Dot on={p.ready} />
            <span>
              <span className="block font-medium">{p.name}</span>
              <span className="block text-base text-ink-2">{p.note}</span>
            </span>
          </li>
        ))}
      </ul>
      <div>
        <Button variant="secondary" size="m" onClick={() => refreshStudio(true)}>
          Check again
        </Button>
      </div>

      {saved && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-[36ch] text-base text-ink-2">Model used with your Claude plan.</p>
          <Segmented
            label="Claude model"
            options={[
              { value: "sonnet", label: "Sonnet" },
              { value: "opus", label: "Opus" },
            ]}
            value={saved.claudeModel}
            onChange={(claudeModel) => void save({ claudeModel })}
          />
        </div>
      )}

      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save({ api: { url, model, key } });
        }}
      >
        <p className="text-base text-ink-2">
          Your own API key: any OpenAI-style address (OpenAI, Anthropic, Google, OpenRouter). That service bills each film.
        </p>
        <label className="grid gap-1 text-base">
          Address
          <input className={INPUT} type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://openrouter.ai/api/v1" />
        </label>
        <label className="grid gap-1 text-base">
          Model
          <input className={INPUT} value={model} onChange={(e) => setModel(e.target.value)} placeholder="the model's name" />
        </label>
        <label className="grid gap-1 text-base">
          Key
          <input
            className={INPUT}
            type="password"
            autoComplete="off"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={saved?.api.hasKey ? "A key is saved. Leave empty to keep it." : "Paste your key"}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="secondary" size="m">
            Save
          </Button>
          <span aria-live="polite" className="text-base text-ink-2">
            {said}
          </span>
        </div>
      </form>
    </>
  );
}
