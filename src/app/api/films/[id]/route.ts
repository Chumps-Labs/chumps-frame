import { changeFilm, deleteFilm, readFilm, visitorOf } from "@/server/films";
import { changeShape } from "@/server/shapes";
import { runOfFilm, stopRun } from "@/server/studio/runs";

export const dynamic = "force-dynamic";

interface Context {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, { params }: Context) {
  const visitor = visitorOf(request);
  const { id } = await params;
  const record = visitor ? await readFilm(visitor, id) : null;
  if (!record) return Response.json({ error: "That film is not here." }, { status: 404 });
  return Response.json(record);
}

export async function PATCH(request: Request, { params }: Context) {
  const visitor = visitorOf(request);
  const { id } = await params;
  const body = changeShape.safeParse(await request.json().catch(() => null));
  if (!visitor || !body.success) {
    return Response.json({ error: "Those changes could not be saved." }, { status: 400 });
  }
  const saved = await changeFilm(visitor, id, body.data);
  if (!saved) return Response.json({ error: "That film is not here." }, { status: 404 });
  return Response.json({ ok: true });
}

/** Deletes a film for good. Whatever is being made for it stops first. */
export async function DELETE(request: Request, { params }: Context) {
  const visitor = visitorOf(request);
  const { id } = await params;
  if (!visitor || !(await readFilm(visitor, id))) return Response.json({ error: "That film is not here." }, { status: 404 });
  const run = await runOfFilm(id);
  if (run?.state === "running") stopRun(run.id);
  await deleteFilm(visitor, id);
  return Response.json({ ok: true });
}
