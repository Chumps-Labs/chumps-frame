/**
 * Everything this app knows about how the motion engine talks.
 *
 * The engine's source was not available when this was written. The command
 * names below come from the brief. The request and response shapes do not
 * exist here yet, and they are left empty instead of guessed. While any of
 * them is null the app stays in demo mode, even if the engine is running.
 */

export const ENGINE_COMMANDS = [
  "capture",
  "screenshot",
  "plan",
  "outline",
  "write",
  "check",
  "sheet",
  "still",
  "render",
  "library",
  "use",
  "props",
  "prop",
  "make",
  "look",
] as const;
export type EngineCommand = (typeof ENGINE_COMMANDS)[number];

/** Find known command names anywhere in the answer to GET /v1, without assuming its layout. */
export function readCommands(answer: unknown): EngineCommand[] {
  const text = JSON.stringify(answer ?? "");
  return ENGINE_COMMANDS.filter((command) => new RegExp(`["/]${command}["/?]`).test(text));
}

type ToEngine = (input: unknown) => unknown;
type FromEngine = (answer: unknown) => unknown;

/** Fill these from `GET /v1`, `pnpm mgs guide` and the existing web app, then live mode switches itself on. */
export const SHAPES: Record<"capture" | "screenshot" | "outline" | "write" | "check" | "render", { send: ToEngine; read: FromEngine } | null> & {
  job: FromEngine | null;
} = {
  capture: null,
  screenshot: null,
  outline: null,
  write: null,
  check: null,
  render: null,
  job: null,
};

export const shapesKnown = (): boolean => Object.values(SHAPES).every(Boolean);
