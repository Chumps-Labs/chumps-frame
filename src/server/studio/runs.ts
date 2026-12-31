import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { AI_SHORT, secondsFor, type StepPlan } from "@/api/progress";
import type { EngineAi, FilmInWork, RunResult, RunStep, RunView } from "@/api/studioTypes";
import { STUDIO, readJson, writeJson } from "./local";
import type { Session } from "./sessions";
import { record, timings as readTimings } from "./timings";

/**
 * A run is one long job: planning a film or rendering it. It carries on in the
 * server while the browser asks how it is getting on, so a reload loses nothing.
 * Its result belongs to nobody until a page has saved it in its film: a film can
 * be left while it is made, and has it all when it is opened again.
 */

interface Live {
  view: RunView;
  abort: AbortController;
  run: Run;
}

const shared = globalThis as typeof globalThis & { chumpsRuns?: Map<string, Live> };
const running = (shared.chumpsRuns ??= new Map<string, Live>());

const file = (id: string) => join(STUDIO, "runs", `${id}.json`);

/** The latest run of each film, and whether its result has been saved there. */
const LATEST = join(STUDIO, "runs", "by-film.json");
type Latest = Record<string, { id: string; taken?: boolean }>;
let noting: Promise<unknown> = Promise.resolve();
const latest = async (): Promise<Latest> => (await readJson<Latest>(LATEST).catch(() => null)) ?? {};
function note(change: (all: Latest) => Latest) {
  noting = noting.then(async () => writeJson(LATEST, Object.fromEntries(Object.entries(change(await latest())).slice(-60)))).catch(() => {});
  return noting;
}

const words = (characters: number) => Math.round(characters / 5).toLocaleString("en");

export class Run {
  private saving: Promise<unknown> = Promise.resolve();
  private readonly started = Date.now();
  private stepStarted = Date.now();
  /** How much of the current step is done, when something says. */
  private fraction: number | null = null;
  private engineSaid = "";
  private watching: Session | null = null;
  private highest = 0;
  /** Some of the current step was already done before: how long it took says nothing about the next film. */
  private halfDone = false;

  constructor(
    readonly view: RunView,
    readonly signal: AbortSignal,
    private readonly timings: Record<string, number>,
  ) {}

  save() {
    const copy = structuredClone(this.snapshot());
    this.saving = this.saving.then(() => writeJson(file(copy.id), copy)).catch(() => {});
    return this.saving;
  }

  private make(plan: StepPlan): RunStep {
    return { ...plan, state: "waiting", estimate: Math.round(secondsFor(plan, this.timings)) };
  }

  /** The steps to come, shown greyed until their turn. */
  plan(steps: StepPlan[]) {
    this.view.steps.push(...steps.map((s) => this.make(s)));
    void this.save();
  }

  private get current() {
    return this.view.steps.find((s) => s.state === "working");
  }

  /** Ends the step in hand and remembers how long it took. */
  private finish(state: "done" | "failed") {
    const current = this.current;
    if (!current) return;
    current.seconds = Math.round((Date.now() - this.stepStarted) / 1000);
    current.state = state;
    if (state === "done" && !this.halfDone) record(current.key, (Date.now() - this.stepStarted) / 1000 / Math.max(1, current.units));
  }

  /**
   * Starts a step. A planned one is found by its key; anything before it that
   * never happened is dropped. A step nobody planned is put in place.
   */
  step(plan: StepPlan) {
    this.finish("done");
    const steps = this.view.steps;
    const reached = steps.reduce((last, s, i) => (s.state === "waiting" ? last : i), -1);
    let at = steps.findIndex((s, i) => i > reached && s.state === "waiting" && s.key === plan.key);
    if (at === -1) {
      at = reached + 1;
      steps.splice(at, 0, this.make(plan));
    } else {
      steps.splice(reached + 1, at - reached - 1);
      at = reached + 1;
    }
    Object.assign(steps[at], this.make(plan), { state: "working" });
    this.stepStarted = Date.now();
    this.fraction = null;
    this.halfDone = false;
    this.engineSaid = "";
    this.view.detail = "";
    void this.save();
  }

  /** The engine is busy with another film. A change that was about to begin has not begun after all. */
  waits(plan: StepPlan) {
    const steps = this.view.steps;
    const at = steps.findIndex((s) => s.state === "working");
    if (at === -1 || !steps[at].key.startsWith("change")) return this.step(plan);
    steps[at] = { ...steps[at], state: "waiting", seconds: undefined };
    steps.splice(at, 0, { ...this.make(plan), state: "working" });
    this.stepStarted = Date.now();
    this.fraction = null;
    this.engineSaid = "";
    void this.save();
  }

  /** Swaps one planned step for several, such as one per drawn shot. */
  expand(key: string, plans: StepPlan[]) {
    const at = this.view.steps.findIndex((s) => s.state === "waiting" && s.key === key);
    if (at !== -1) this.view.steps.splice(at, 1, ...plans.map((p) => this.make(p)));
    void this.save();
  }

  /** The step in hand did not work, but the film can go on without it. */
  skip(why: string) {
    const current = this.current;
    if (current) {
      this.finish("failed");
      current.label = `${current.label}: ${why}`.slice(0, 120);
    }
    void this.save();
  }

  /** What is happening, in words. */
  detail(text: string) {
    this.engineSaid = text.slice(0, 200);
    void this.save();
  }

  /** Part of the current step was kept from an earlier try. */
  kept() {
    this.halfDone = true;
  }

  /** How many of its kind the current step turns out to be, such as the things that have to be drawn. */
  units(n: number) {
    const current = this.current;
    if (!current || current.units === n) return;
    current.units = n;
    current.estimate = Math.round(secondsFor(current, this.timings));
  }

  /** How much of the current step is done, from 0 to 1. */
  progress(fraction: number) {
    this.fraction = Math.max(0, Math.min(1, fraction));
    void this.save();
  }

  /** Reads the model's words as they come, for the live line. */
  watch(session: Session) {
    this.watching = session;
  }

  private activity(): string {
    const waiting = this.watching?.waiting;
    if (waiting && waiting.until > Date.now()) return `${waiting.why}; asking again in ${Math.ceil((waiting.until - Date.now()) / 1000)} s`;
    const asking = this.watching?.asking;
    if (!asking || !this.current) return "";
    const who = AI_SHORT[this.watching!.ai as EngineAi];
    if (asking.wrote > 100) return `${who} is writing, ${words(asking.wrote)} words so far`;
    if (asking.thought > 100) return `${who} is thinking, ${words(asking.thought)} words so far`;
    if (this.watching!.ai === "qwen") return "Qwen is reading what it was given";
    return `Waiting for ${who} to answer`;
  }

  /** The view as the browser sees it now, with time left and overall progress worked out. */
  snapshot(): RunView {
    const view = this.view;
    const elapsed = (Date.now() - this.started) / 1000;
    if (view.state !== "running") return { ...view, detail: "", left: null, elapsed: Math.round(view.elapsed || elapsed), percent: view.state === "done" ? 100 : view.percent };
    const current = this.current;
    const stepTime = (Date.now() - this.stepStarted) / 1000;
    let stepLeft = 0;
    let slow = false;
    if (current) {
      current.seconds = Math.round(stepTime);
      slow = stepTime > current.estimate * 1.5 + 20;
      if (this.fraction !== null && this.fraction > 0.05) stepLeft = (stepTime / this.fraction) * (1 - this.fraction);
      else stepLeft = Math.max(current.estimate - stepTime, stepTime * 0.15);
    }
    const waiting = view.steps.filter((s) => s.state === "waiting").reduce((t, s) => t + s.estimate, 0);
    const spent = view.steps.filter((s) => s.state !== "waiting" && s !== current && s.key !== "wait").reduce((t, s) => t + (s.seconds ?? 0), 0) + (current && current.key !== "wait" ? stepTime : 0);
    const left = stepLeft + waiting;
    // Never goes backwards, even when a longer step is found along the way.
    this.highest = Math.max(this.highest, Math.min(99, (spent / Math.max(1, spent + left)) * 100));
    const detail = [this.engineSaid, this.activity()]
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(". ");
    return { ...view, detail, percent: Math.round(this.highest), left: Math.round(left), elapsed: Math.round(elapsed), slow };
  }

  /** Marks the end. Steps that never happened are dropped. */
  end(state: "done" | "failed" | "stopped") {
    this.finish(state === "done" ? "done" : "failed");
    this.view.steps = this.view.steps.filter((s) => s.state !== "waiting");
    this.view.state = state;
    this.view.elapsed = Math.round((Date.now() - this.started) / 1000);
    if (state === "done") this.view.percent = 100;
  }
}

/** There is no room for this run: an AI on this computer makes another film, or this very film is being made. */
export class Busy extends Error {}

/**
 * Starts a run. AI plans work somewhere else and make films side by side; an AI on this computer has the memory for one film,
 * so while it makes one, a second is refused before anything of it has begun.
 */
export async function startRun(kind: RunView["kind"], filmId: string, by: { ai?: EngineAi; local?: boolean }, work: (run: Run) => Promise<RunResult>): Promise<RunView> {
  const view: RunView = { id: randomUUID(), filmId, kind, ...by, state: "running", steps: [], detail: "", percent: 0, left: null, elapsed: 0 };
  const abort = new AbortController();
  const run = new Run(view, abort.signal, await readTimings());
  const going = [...running.values()].filter((r) => r.view.state === "running");
  // Two windows can have the same film open. Two runs on it would write over each other's work.
  if (going.some((r) => r.view.filmId === filmId && !r.abort.signal.aborted)) throw new Busy("This film is being made already, in another window. Load this page again to follow it.");
  const other = by.local && going.find((r) => r.view.local);
  if (other) throw new Busy(`${AI_SHORT[other.view.ai!]} is making another film on this computer (${other.run.snapshot().percent}% done), and there is room for one at a time. Wait for it, or pick an AI plan for this one.`);
  running.set(view.id, { view, abort, run });
  await run.save();
  await note(({ [filmId]: _before, ...others }) => ({ ...others, [filmId]: { id: view.id } }));
  void work(run)
    .then((result) => {
      run.end("done");
      view.result = result;
    })
    .catch((error: Error) => {
      run.end(abort.signal.aborted ? "stopped" : "failed");
      if (!abort.signal.aborted) {
        view.error = (error.message || "Something went wrong.").slice(0, 900);
        console.error(`Run ${view.id} failed:`, error);
      }
    })
    .finally(() => {
      void run.save().then(() => running.delete(view.id));
    });
  return run.snapshot();
}

export async function readRun(id: string): Promise<RunView | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const live = running.get(id);
  if (live) return live.run.snapshot();
  const view = await readJson<RunView>(file(id));
  // Recorded as running but not running here: the app restarted in the middle of it.
  if (view?.state === "running") return { ...view, state: "failed", left: null, error: "The app restarted while this was running. Send it again." };
  return view;
}

export function stopRun(id: string) {
  running.get(id)?.abort.abort();
  return takeRun(id);
}

/** A page has saved what came of it, or nobody wants it. */
export const takeRun = (id: string) => note((all) => Object.fromEntries(Object.entries(all).map(([film, run]) => [film, run.id === id ? { ...run, taken: true } : run])));

/** What is being made for a film, or was made while nobody had it open. */
export async function runOfFilm(filmId: string): Promise<RunView | null> {
  await noting;
  const run = (await latest())[filmId];
  const view = run && !run.taken ? await readRun(run.id) : null;
  return view && view.state !== "stopped" ? view : null;
}

export async function filmsInWork(): Promise<FilmInWork[]> {
  await noting;
  const waiting = Object.entries(await latest()).filter(([, run]) => !run.taken);
  const views = await Promise.all(waiting.map(([, run]) => readRun(run.id)));
  return views.flatMap((v) => (v && v.state !== "stopped" ? [{ filmId: v.filmId, state: v.state, percent: v.percent, waits: v.state === "running" && v.steps.some((s) => s.state === "working" && s.key === "wait"), local: Boolean(v.local) }] : []));
}
