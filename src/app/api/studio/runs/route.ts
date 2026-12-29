import { runShape } from "@/server/shapes";
import { localOnly, selfOrigin } from "@/server/studio/local";
import { planFilm, renderFilm } from "@/server/studio/pipeline";
import { startRun } from "@/server/studio/runs";
import type { PlanRequest, RenderRequest } from "@/api/studioTypes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Starts planning or rendering a film. The browser then follows it at /api/studio/runs/<id>. */
export async function POST(request: Request) {
  const refused = localOnly(request);
  if (refused) return refused;
  const body = runShape.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: `That could not be sent to the engine: ${body.error.issues[0]?.path.join(".")}` }, { status: 400 });
  const input = body.data;
  const origin = selfOrigin(request);
  const view = await startRun(input.kind, input.filmId, (run) =>
    input.kind === "plan" ? planFilm(run, input as PlanRequest & { palette?: string[] }, origin) : renderFilm(run, input as RenderRequest),
  );
  return Response.json(view, { status: 202 });
}
