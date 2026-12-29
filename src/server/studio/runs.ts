import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { RunResult, RunView } from "@/api/studioTypes";
import { STUDIO, readJson, writeJson } from "./local";

/**
 * A run is one long job: planning a film or rendering it. It carries on in the
 * server while the browser asks how it is getting on, so a reload loses nothing.
 */

const shared = globalThis as typeof globalThis & { chumpsRuns?: Map<string, { view: RunView; abort: AbortController }> };
const running = (shared.chumpsRuns ??= new Map());

const file = (id: string) => join(STUDIO, "runs", `${id}.json`);

export class Run {
  private saving: Promise<unknown> = Promise.resolve();
  constructor(
    readonly view: RunView,
    readonly signal: AbortSignal,
  ) {}

  save() {
    const copy = structuredClone(this.view);
    this.saving = this.saving.then(() => writeJson(file(copy.id), copy)).catch(() => {});
    return this.saving;
  }

  /** Finishes the step in hand and starts the next. */
  step(label: string) {
    const last = this.view.steps.at(-1);
    if (last?.state === "working") last.state = "done";
    this.view.steps.push({ label, state: "working" });
    this.view.detail = "";
    this.view.percent = null;
    void this.save();
  }

  /** The step in hand did not work, but the film can go on without it. */
  skip(why: string) {
    const last = this.view.steps.at(-1);
    if (last) {
      last.state = "failed";
      last.label = `${last.label}: ${why}`.slice(0, 120);
    }
    void this.save();
  }

  detail(text: string) {
    this.view.detail = text.slice(0, 200);
    void this.save();
  }

  percent(value: number) {
    this.view.percent = Math.max(0, Math.min(100, Math.round(value)));
    void this.save();
  }
}

export async function startRun(kind: RunView["kind"], filmId: string, work: (run: Run) => Promise<RunResult>): Promise<RunView> {
  const view: RunView = { id: randomUUID(), filmId, kind, state: "running", steps: [], detail: "", percent: null };
  const abort = new AbortController();
  const run = new Run(view, abort.signal);
  running.set(view.id, { view, abort });
  await run.save();
  void work(run)
    .then((result) => {
      const last = view.steps.at(-1);
      if (last?.state === "working") last.state = "done";
      view.state = "done";
      view.result = result;
    })
    .catch((error: Error) => {
      const last = view.steps.at(-1);
      if (last?.state === "working") last.state = "failed";
      view.state = abort.signal.aborted ? "stopped" : "failed";
      if (!abort.signal.aborted) {
        view.error = (error.message || "Something went wrong.").slice(0, 900);
        console.error(`Run ${view.id} failed:`, error);
      }
    })
    .finally(() => {
      view.detail = "";
      void run.save().then(() => running.delete(view.id));
    });
  return view;
}

export async function readRun(id: string): Promise<RunView | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const live = running.get(id);
  if (live) return live.view;
  const view = await readJson<RunView>(file(id));
  // Recorded as running but not running here: the app restarted in the middle of it.
  if (view?.state === "running") return { ...view, state: "failed", error: "The app restarted while this was running. Send it again." };
  return view;
}

export function stopRun(id: string) {
  running.get(id)?.abort.abort();
}
