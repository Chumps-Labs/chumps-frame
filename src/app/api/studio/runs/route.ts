import { runShape } from "@/server/shapes";
import { runsHere } from "@/server/studio/ai";
import { localOnly, selfOrigin } from "@/server/studio/local";
import { planFilm, renderFilm } from "@/server/studio/pipeline";
import { Busy, filmsInWork, runOfFilm, startRun } from "@/server/studio/runs";
import type { PlanRequest, RenderRequest } from "@/api/studioTypes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What is being made for one film, or which films are being made. */
export async function GET(request: Request) {
  const refused = localOnly(request);
  if (refused) return refused;
  const film = new URL(request.url).searchParams.get("film");
  const headers = { "cache-control": "no-store" };
  return film ? Response.json({ run: await runOfFilm(film) }, { headers }) : Response.json({ films: await filmsInWork() }, { headers });
}

/** Starts planning or rendering a film. The browser then follows it at /api/studio/runs/<id>. */
export async function POST(request: Request) {
  const refused = localOnly(request);
  if (refused) return refused;
  const body = runShape.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: `That could not be sent to the engine: ${body.error.issues[0]?.path.join(".")}` }, { status: 400 });
  const input = body.data;
  const origin = selfOrigin(request);
  const by = input.kind === "plan" ? { ai: input.ai, local: await runsHere(input.ai, input.choice) } : {};
  try {
    const view = await startRun(input.kind, input.filmId, by, (run) =>
      input.kind === "plan" ? planFilm(run, input as PlanRequest & { palette?: string[] }, origin) : renderFilm(run, input as RenderRequest),
    );
    return Response.json(view, { status: 202 });
  } catch (error) {
    if (error instanceof Busy) return Response.json({ error: error.message }, { status: 409 });
    throw error;
  }
}
