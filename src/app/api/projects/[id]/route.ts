import { changeProject, deleteProject, visitorOf } from "@/server/films";
import { projectChangeShape } from "@/server/shapes";

export const dynamic = "force-dynamic";

interface Context {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: Context) {
  const visitor = visitorOf(request);
  const { id } = await params;
  const body = projectChangeShape.safeParse(await request.json().catch(() => null));
  if (!visitor || !body.success) return Response.json({ error: "Those changes could not be saved." }, { status: 400 });
  if (!(await changeProject(visitor, id, body.data))) return Response.json({ error: "That project is not here." }, { status: 404 });
  return Response.json({ ok: true });
}

/** The project goes; the films in it stay. */
export async function DELETE(request: Request, { params }: Context) {
  const visitor = visitorOf(request);
  const { id } = await params;
  if (!visitor || !(await deleteProject(visitor, id))) return Response.json({ error: "That project is not here." }, { status: 404 });
  return Response.json({ ok: true });
}
