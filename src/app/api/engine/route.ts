import { readCommands, shapesKnown } from "@/api/adapters";
import type { EngineStatus } from "@/api/types";

export const dynamic = "force-dynamic";

const ENGINE = process.env.MGS_API_URL ?? "http://127.0.0.1:5110";
const PLANNER = process.env.MGS_MODEL_URL ?? "http://127.0.0.1:8081";
const PATIENCE = 800;

async function commands(): Promise<number> {
  try {
    const answer = await fetch(new URL("/v1", ENGINE), { signal: AbortSignal.timeout(PATIENCE), cache: "no-store" });
    return answer.ok ? readCommands(await answer.json()).length : 0;
  } catch {
    return 0;
  }
}

async function answers(address: string): Promise<boolean> {
  try {
    await fetch(address, { signal: AbortSignal.timeout(PATIENCE), cache: "no-store" });
    return true;
  } catch {
    return false;
  }
}

/** Is the motion engine there, and is its planning model running? Neither address is sent to the browser. */
export async function GET() {
  const [found, planner] = await Promise.all([commands(), answers(PLANNER)]);
  const status: EngineStatus = {
    mode: found > 0 && shapesKnown() ? "live" : "demo",
    engine: found > 0 ? "found" : "missing",
    planner,
  };
  return Response.json(status);
}
