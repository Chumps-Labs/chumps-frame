import { providers } from "@/server/studio/ai";
import { engineUp } from "@/server/studio/engine";
import { localOnly } from "@/server/studio/local";
import { timings } from "@/server/studio/timings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Is the engine running, and which AIs can plan a film right now? */
export async function GET(request: Request) {
  const refused = localOnly(request);
  if (refused) return refused;
  const fresh = new URL(request.url).searchParams.has("fresh");
  const [engine, { list, checking }, times] = await Promise.all([engineUp(), providers(fresh), timings()]);
  return Response.json({ engine, providers: list, checking, timings: times }, { headers: { "cache-control": "no-store" } });
}
