import { PlainError } from "@/api/types";
import { visitorOf } from "@/server/films";
import { readSite } from "@/server/readSite";
import { linkShape } from "@/server/shapes";

export const dynamic = "force-dynamic";

/** Read a product page. The address rules live in readSite, not in the browser. */
export async function POST(request: Request) {
  const body = linkShape.safeParse(await request.json().catch(() => null));
  if (!visitorOf(request) || !body.success) {
    return Response.json({ error: "That does not look like a web address." }, { status: 400 });
  }
  try {
    return Response.json(await readSite(body.data.link));
  } catch (error) {
    const message = error instanceof PlainError ? error.message : "That site could not be read.";
    return Response.json({ error: message }, { status: 422 });
  }
}
