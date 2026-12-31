"use client";

import { useEffect, useId, useRef, useState } from "react";
import { OTHERS, plainUrl, SERVICES } from "@/api/services";
import { readAiSettings, saveAiSettings } from "@/api/studioClient";
import { EFFORT_NAMES, isKeyAi, type AiProvider, type AiSettings, type Effort, type KeyAi } from "@/api/studioTypes";
import { Button } from "@/ui/Button";
import { Segmented } from "@/ui/Segmented";
import { useStudio } from "./store";

export const FIELD = "min-h-10 w-full rounded-lg border border-line bg-surface px-3 text-base placeholder:text-ink-2";

/** "GPT-6.3-Astra, medium": what an AI is set to, in few words. */
export function setTo(p: AiProvider | undefined): string {
  if (!p) return "";
  if (p.gone) return `${p.gone} is gone, pick another`;
  const model = p.models.find((m) => m.id === p.model)?.name ?? p.model;
  return [model, p.effort && EFFORT_NAMES[p.effort].toLowerCase()].filter(Boolean).join(", ");
}

/** Whether there is anything to set: a key, or a model of one that is signed in. OpenCode is ready only once a model is picked. */
export const settable = (p: AiProvider) => isKeyAi(p.id) || (p.models.length > 0 && (p.ready || p.id === "opencode"));

/** The model an AI is asked with and how hard it thinks. Kept at once, for every film sent from this browser from now on; one that is being made keeps its own. */
export const ModelAndEffort = ({ provider }: { provider: AiProvider }) => <Choices key={`${provider.id} ${provider.model} ${provider.effort} ${provider.gone ?? ""}`} provider={provider} />;

function Choices({ provider }: { provider: AiProvider }) {
  const { pick, refreshStudio } = useStudio.getState();
  const [picked, setPicked] = useState({ model: provider.gone ? "" : provider.model, effort: provider.effort });
  const [said, setSaid] = useState("");
  const id = useId();

  const model = provider.models.find((m) => m.id === picked.model);
  const byKey = isKeyAi(provider.id);
  const efforts = model?.efforts ?? (byKey && picked.model ? (["low", "medium", "high"] as Effort[]) : []);
  // These think as much as they find right unless they are told.
  const auto = byKey || provider.id === "qwen" || provider.id === "opencode";
  const save = async (next: { model: string; effort: Effort | "" }) => {
    const known = provider.models.find((m) => m.id === next.model)?.efforts;
    if (next.effort && known && !known.includes(next.effort)) next = { ...next, effort: known.includes("medium") ? "medium" : (known[0] ?? "") };
    setPicked(next);
    pick(provider.id, next);
    // The first model picked for an AI is what other browsers on this computer begin with.
    if (provider.picked) return;
    try {
      await saveAiSettings({ choice: { ai: provider.id, ...next } });
      setSaid("");
      refreshStudio(true);
    } catch (error) {
      setSaid((error as Error).message);
    }
  };

  return (
    <div className="grid gap-3">
      {provider.models.length > 24 || (byKey && !provider.models.length) ? (
        // A service can offer hundreds: typing narrows them down, and any name can be typed.
        <label className="grid gap-1 text-[15px]">
          Model
          <input className={FIELD} list={id} defaultValue={picked.model} key={picked.model} placeholder="Type to find a model" onBlur={(e) => e.target.value.trim() !== picked.model && void save({ ...picked, model: e.target.value.trim() })} />
          <datalist id={id}>
            {provider.models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </datalist>
          {model?.note && <span className="text-ink-2">{model.note}</span>}
        </label>
      ) : provider.models.length > 1 ? (
        <label className="grid gap-1 text-[15px]">
          Model
          <select className={FIELD} value={model ? picked.model : ""} onChange={(e) => void save({ ...picked, model: e.target.value })}>
            {!model && (
              <option value="" disabled>
                Pick a model
              </option>
            )}
            {provider.models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          {model?.note && <span className="text-ink-2">{model.note}</span>}
        </label>
      ) : null}
      {efforts.length > 0 && (
        <div className="grid gap-1 text-[15px]">
          Reasoning
          <div className="scroll-thin max-w-full overflow-x-auto">
            <Segmented
              label={`How hard ${provider.name} thinks`}
              options={[...(auto ? [{ value: "auto", label: "Auto" }] : []), ...efforts.map((e) => ({ value: e as string, label: EFFORT_NAMES[e] }))]}
              value={picked.effort || "auto"}
              onChange={(e) => void save({ ...picked, effort: e === "auto" ? "" : (e as Effort) })}
            />
          </div>
          <span className="text-ink-2">More reasoning makes better films, takes longer{provider.local ? "." : byKey ? " and costs more." : " and uses more of your allowance."}</span>
        </div>
      )}
      {said && (
        <p role="alert" className="text-[15px] text-bad">
          {said}
        </p>
      )}
    </div>
  );
}

/** Your own key for one service, then its model. The key is kept in a file on this computer and never comes back to the browser. */
export function KeyAndModel({ provider }: { provider: AiProvider }) {
  const { refreshStudio } = useStudio.getState();
  const ai = provider.id as KeyAi;
  const [saved, setSaved] = useState<AiSettings>();
  const [changing, setChanging] = useState(false);
  const [url, setUrl] = useState("");
  const [key, setKey] = useState("");
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const told = useRef<HTMLParagraphElement>(null);
  // What the service said about the key is no use below the edge of the menu.
  useEffect(() => {
    if (said) told.current?.scrollIntoView({ block: "nearest" });
  }, [said]);

  useEffect(() => {
    readAiSettings().then(
      (s) => {
        setSaved(s);
        setUrl(s.url);
      },
      () => setSaid("Settings could not be read."),
    );
  }, []);

  const other = ai === "api";
  const service = other ? OTHERS.find((s) => s.url === plainUrl(url)) : SERVICES[ai];
  const has = Boolean(saved && (saved.keys[ai] || (other && saved.url)));
  const save = async (next: { key?: string; url?: string; remove?: boolean }) => {
    setBusy(true);
    setSaid(next.remove ? "" : "Asking the service…");
    try {
      const now = await saveAiSettings({ key: { ai, ...next } });
      setSaved(now);
      setKey("");
      setChanging(false);
      setSaid(next.remove ? "The key is gone from this computer." : "Saved.");
      if (next.remove) setUrl("");
      refreshStudio(true);
    } catch (error) {
      setSaid((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!saved) return <p className="text-[15px] text-ink-2">{said || "One moment…"}</p>;
  const answer = (
    <p ref={told} aria-live="polite" className="scroll-mb-3 text-[15px] font-medium">
      {said}
    </p>
  );
  if (has && !changing) {
    return (
      <div className="grid gap-3">
        <ModelAndEffort provider={provider} />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="m" onClick={() => (setSaid(""), setChanging(true))}>
            Change key
          </Button>
          <Button variant="quiet" size="m" disabled={busy} onClick={() => void save({ remove: true })}>
            Remove key
          </Button>
        </div>
        {answer}
      </div>
    );
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save({ key, ...(other && { url }) });
      }}
    >
      {other && (
        <label className="grid gap-1 text-[15px]">
          Address
          <input className={FIELD} type="url" required list="services" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/v1" />
          <datalist id="services">
            {OTHERS.map((s) => (
              <option key={s.url} value={s.url}>
                {s.name}
              </option>
            ))}
          </datalist>
          <span className="text-ink-2">Any service that answers in OpenAI&rsquo;s way, such as {OTHERS.map((s) => s.name).join(", ")}, or a server of your own.</span>
        </label>
      )}
      <label className="grid gap-1 text-[15px]">
        {other ? "API key" : `${SERVICES[ai].name} API key`}
        <input className={FIELD} type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={has ? "Paste the new key" : "Paste your key"} />
        <span className="text-ink-2">
          {service ? `Make one at ${service.keys}. ` : ""}
          It stays on this computer. {service?.name ?? "The service"} bills you for what you use.
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="m" disabled={busy || (other ? !url.trim() : !key.trim())}>
          Save key
        </Button>
        {has && (
          <Button variant="quiet" size="m" onClick={() => (setSaid(""), setChanging(false))}>
            Back
          </Button>
        )}
      </div>
      {answer}
    </form>
  );
}
