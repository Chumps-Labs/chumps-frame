import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { EngineData } from "@/api/studioTypes";
import { logoShape } from "@/server/shapes";
import { folderOf, must } from "@/server/studio/engine";
import { localOnly } from "@/server/studio/local";
import { makeStills } from "@/server/studio/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The person's own logo, used on the end card. */
export async function POST(request: Request) {
  const refused = localOnly(request);
  if (refused) return refused;
  const body = logoShape.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Use an SVG or PNG logo under 2 MB." }, { status: 400 });
  const engine = body.data.engine as EngineData;
  try {
    const dir = await folderOf(engine.project);
    const png = body.data.data.startsWith("data:image/png");
    const bytes = Buffer.from(body.data.data.split(",")[1], "base64");
    const logo = `logo-own.${png ? "png" : "svg"}`;
    await writeFile(join(dir, logo), bytes);
    const brand = { ...engine.brand, logo };
    await must("save", { project: engine.project, file: "brand.json", text: JSON.stringify(brand, null, 2) });
    const stills = await makeStills(engine.project, dir, engine.video);
    return Response.json({ ...engine, brand, stills } satisfies EngineData);
  } catch (error) {
    return Response.json({ error: (error as Error).message.slice(0, 600) }, { status: 422 });
  }
}
