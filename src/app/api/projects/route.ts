import { createProject, listProjects, visitorOf } from "@/server/films";
import { projectShape } from "@/server/shapes";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const visitor = visitorOf(request);
  if (!visitor) return Response.json({ error: "Missing visitor id." }, { status: 400 });
  return Response.json({ projects: await listProjects(visitor) });
}

export async function POST(request: Request) {
  const visitor = visitorOf(request);
  const body = projectShape.safeParse(await request.json().catch(() => null));
  if (!visitor || !body.success) return Response.json({ error: "That project could not be saved." }, { status: 400 });
  await createProject(visitor, body.data);
  return Response.json({ ok: true }, { status: 201 });
}
