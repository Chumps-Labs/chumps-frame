import { AI_IDS, type EngineAi } from "./studioTypes";

/**
 * The steps of a run, and how long each takes. The server builds its progress
 * from these, and the dashboard uses the same list to estimate before sending.
 */

export const AI_SHORT: Record<EngineAi, string> = {
  qwen: "Qwen",
  claude: "Claude",
  chatgpt: "ChatGPT",
  antigravity: "Antigravity",
  opencode: "OpenCode",
  "claude-custom": "Claude Code",
  openrouter: "your OpenRouter model",
  openai: "your OpenAI model",
  anthropic: "Claude, with your key",
  google: "Gemini, with your key",
  api: "your API model",
};

/**
 * Seconds per unit to start from, measured on a laptop with an RTX 5050 and
 * replaced by this computer's own times as films are made. A unit is one of
 * the thing: a picture, a shot, or a second of film to render.
 */
export const DEFAULT_TIMINGS: Record<string, number> = {
  link: 4,
  setup: 3,
  capture: 20,
  check: 12,
  stills: 4,
  "name:qwen": 30,
  "screens:qwen": 60,
  // A film about a product by the local model, one page of its work after another.
  "film-read:qwen": 60,
  "film-ideas:qwen": 70,
  "film-choose:qwen": 30,
  "film-shots:qwen": 30,
  "film-things:qwen": 45,
  "film-build:qwen": 200,
  "film-stage:qwen": 70,
  "film-look:qwen": 150,
  // Every AI that works somewhere else starts from the same guesses, until this computer has timed it. It directs the whole
  // film at once, builds its things two at a time, and then looks at every shot of it.
  ...Object.fromEntries(
    AI_IDS.filter((ai) => ai !== "qwen" && ai !== "demo").flatMap((ai) =>
      Object.entries({ name: 25, screens: 20, "film-read": 25, "film-direct": 170, "film-screen": 90, "film-build": 130, "film-look": 120, shot: 330, compose: 130, plan: 60, change: 90 }).map(([kind, s]) => [`${kind}:${ai}`, s]),
    ),
  ),
  "change:qwen": 420,
  "shot:qwen": 420,
  "render-draft": 2.3,
  "render-final": 3.3,
};

export interface StepPlan {
  /** Where its usual time is kept. */
  key: string;
  label: string;
  units: number;
}

export interface RunShape {
  ai: EngineAi;
  /** A change to a film that is already planned. */
  change: boolean;
  link: boolean;
  pictures: number;
  /** A hand-drawn style: each shot's drawing is written by the model. */
  drawn: boolean;
  /** A built-in look is picked, so a local model does not choose one. */
  lookChosen: boolean;
  shots?: number;
  /** A story, which has no product to name. */
  tale?: boolean;
  /** How long a film was asked for, in seconds. */
  seconds?: number;
}

export function step(kind: string, label: string, ai?: EngineAi, units = 1): StepPlan {
  return { key: ai ? `${kind}:${ai}` : kind, label, units };
}

/** The steps planning a film will go through, as far as can be known beforehand. */
export function planSteps(shape: RunShape): StepPlan[] {
  const { ai } = shape;
  const who = AI_SHORT[ai];
  const shots = shape.shots ?? 5;
  const pictures = shape.pictures ? [step("screens", "Adding your pictures", ai, shape.pictures)] : [];
  const stills = step("stills", "Making the storyboard pictures", undefined, shots);
  if (shape.change) {
    return shape.drawn
      ? [step("shot", `Redrawing with ${who}`, ai), stills]
      : [...pictures, step("change", `Changing the storyboard with ${who}`, ai), stills];
  }
  return [
    ...(shape.link ? [step("link", "Reading your link")] : shape.tale ? [] : [step("name", "Choosing the name and colours", ai)]),
    step("setup", "Setting up the film"),
    ...(shape.link ? [step("capture", "Capturing your website")] : []),
    ...pictures,
    ...filmSteps(ai, shape.seconds ?? 30),
    step("check", "Checking for problems"),
    stills,
  ];
}

/** A film about a product, one page of the model's work after another. */
export const FILM_STEPS: Record<string, string> = {
  read: "Reading what you asked for",
  direct: "Directing the film",
  ideas: "Thinking up ideas",
  choose: "Choosing the idea and how it is made",
  shots: "Listing the shots",
  things: "Listing what has to be built",
  screen: "Designing the product's screens",
  build: "Building the things in 3D",
  stage: "Staging the shots",
  look: "Looking at its own film",
};
/** A capable model holds the whole film in its head, so it is asked fewer, larger questions. */
const LARGE = ["read", "direct", "build", "look"];
const filmSteps = (ai: EngineAi, seconds: number): StepPlan[] => {
  const shots = Math.max(3, Math.round(seconds / 3));
  const local = ai === "qwen";
  const units: Record<string, number> = { build: local ? Math.min(5, 2 + Math.floor(shots / 4)) : 2, stage: Math.ceil(shots / 3), look: Math.ceil(shots / (local ? 3 : 5)) };
  return Object.entries(FILM_STEPS)
    .filter(([kind]) => (local ? kind !== "direct" && kind !== "screen" : LARGE.includes(kind)))
    .map(([kind, label]) => step(`film-${kind}`, label, ai, units[kind] ?? 1));
};

export function secondsFor({ key, units }: Pick<StepPlan, "key" | "units">, timings: Record<string, number>): number {
  return (timings[key] ?? DEFAULT_TIMINGS[key] ?? 30) * units;
}

export const estimatePlan = (shape: RunShape, timings: Record<string, number>) =>
  planSteps(shape).reduce((total, s) => total + secondsFor(s, timings), 0);

export const estimateRender = (filmSeconds: number, formats: number, draft: boolean, timings: Record<string, number>) =>
  secondsFor({ key: draft ? "render-draft" : "render-final", units: filmSeconds * formats }, timings) + 5;

/** A rough length of time, as a person would say it. */
export function about(seconds: number): string {
  if (seconds < 45) return "under a minute";
  if (seconds < 90) return "about a minute";
  return `about ${Math.round(seconds / 60)} min`;
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
