import { createFilm, listFilms, visitorOf } from "@/server/films";
import { createShape } from "@/server/shapes";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const visitor = visitorOf(request);
  if (!visitor) return Response.json({ error: "Missing visitor id." }, { status: 400 });
  return Response.json({ films: await listFilms(visitor) });
}

export async function POST(request: Request) {
  const visitor = visitorOf(request);
  if (!visitor) return Response.json({ error: "Missing visitor id." }, { status: 400 });
  const body = createShape.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "That film could not be saved." }, { status: 400 });
  await createFilm(visitor, body.data);
  return Response.json({ ok: true }, { status: 201 });
}
