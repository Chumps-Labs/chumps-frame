import { randomBytes } from "node:crypto";
import type { EngineAi, ModelChoice } from "@/api/studioTypes";

/**
 * A run gets a private address on the model bridge for as long as it lasts.
 * Stopping the run closes it, which also ends whatever the model was doing.
 */
/** The request a model is working on, counted as its words arrive. */
export interface Asking {
  since: number;
  /** Characters of thinking and of answer so far; only servers that stream say. */
  thought: number;
  wrote: number;
}

export interface Session {
  ai: EngineAi;
  /** It runs on this computer. */
  local: boolean;
  signal: AbortSignal;
  /** What the film is made with, from its first question to its last. */
  made?: ModelChoice & { picked?: boolean };
  /** Why the last request failed, in words worth showing. */
  failure?: string;
  /** Why nothing more is asked in this run: the model that was picked is gone. */
  over?: string;
  asking?: Asking;
  /** The service said not now: when it is asked again. */
  waiting?: { until: number; why: string };
}

export const startAsking = (session: Session): Asking => (session.asking = { since: Date.now(), thought: 0, wrote: 0 });

const shared = globalThis as typeof globalThis & { chumpsSessions?: Map<string, Session> };
const sessions = (shared.chumpsSessions ??= new Map<string, Session>());

export function openSession(ai: EngineAi, local: boolean, signal: AbortSignal) {
  const token = randomBytes(18).toString("hex");
  const session: Session = { ai, local, signal };
  sessions.set(token, session);
  return { token, session, close: () => void sessions.delete(token) };
}

export const sessionOf = (token: string) => sessions.get(token);
