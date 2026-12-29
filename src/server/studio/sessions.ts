import { randomBytes } from "node:crypto";
import type { EngineAi } from "@/api/studioTypes";

/**
 * A run gets a private address on the model bridge for as long as it lasts.
 * Stopping the run closes it, which also ends whatever the model was doing.
 */
export interface Session {
  ai: EngineAi;
  signal: AbortSignal;
  /** Why the last request failed, in words worth showing. */
  failure?: string;
}

const shared = globalThis as typeof globalThis & { chumpsSessions?: Map<string, Session> };
const sessions = (shared.chumpsSessions ??= new Map<string, Session>());

export function openSession(ai: EngineAi, signal: AbortSignal) {
  const token = randomBytes(18).toString("hex");
  const session: Session = { ai, signal };
  sessions.set(token, session);
  return { token, session, close: () => void sessions.delete(token) };
}

export const sessionOf = (token: string) => sessions.get(token);
