import type { EngineData } from "@/api/studioTypes";
import type { Storyboard } from "@/film/types";
import { editShape } from "@/server/shapes";
import { localOnly } from "@/server/studio/local";
import { editFilm } from "@/server/studio/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Hand edits from the storyboard and brand tabs, saved into the engine project. */
export async function POST(request: Request) {
  const refused = localOnly(request);
  if (refused) return refused;
  const body = editShape.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Those changes could not be sent to the engine." }, { status: 400 });
  try {
    return Response.json(await editFilm(body.data.engine as EngineData, body.data.board as Storyboard));
  } catch (error) {
    return Response.json({ error: (error as Error).message.slice(0, 600) }, { status: 422 });
  }
}
