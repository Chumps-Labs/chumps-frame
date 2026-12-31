import { localOnly } from "@/server/studio/local";
import { readRun, stopRun, takeRun } from "@/server/studio/runs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const refused = localOnly(request);
  if (refused) return refused;
  const view = await readRun((await params).id);
  return view ? Response.json(view, { headers: { "cache-control": "no-store" } }) : Response.json({ error: "That run is not here." }, { status: 404 });
}

/** Stop: the model and the engine are left to finish nothing. */
export async function DELETE(request: Request, { params }: Context) {
  const refused = localOnly(request);
  if (refused) return refused;
  await stopRun((await params).id);
  return Response.json({ ok: true });
}

/** A page has saved what came of it in the film. */
export async function PATCH(request: Request, { params }: Context) {
  const refused = localOnly(request);
  if (refused) return refused;
  await takeRun((await params).id);
  return Response.json({ ok: true });
}
