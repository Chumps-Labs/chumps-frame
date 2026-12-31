import { copyFilm, visitorOf } from "@/server/films";
import { copyShape } from "@/server/shapes";

export const dynamic = "force-dynamic";

/** Makes a second film from this one: its chat, versions and pictures, with files of its own. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const visitor = visitorOf(request);
  const { id } = await params;
  const body = copyShape.safeParse(await request.json().catch(() => null));
  if (!visitor || !body.success) return Response.json({ error: "That film could not be copied." }, { status: 400 });
  const film = await copyFilm(visitor, id, body.data.id);
  if (!film) return Response.json({ error: "That film is not here." }, { status: 404 });
  return Response.json({ film }, { status: 201 });
}
