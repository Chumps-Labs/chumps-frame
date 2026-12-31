import { settingsShape } from "@/server/shapes";
import { readSettings, saveSettings } from "@/server/studio/ai";
import { localOnly } from "@/server/studio/local";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return localOnly(request) ?? Response.json(await readSettings());
}

export async function POST(request: Request) {
  const refused = localOnly(request);
  if (refused) return refused;
  const body = settingsShape.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Check the address: it should start with https://" }, { status: 400 });
  const problem = await saveSettings(body.data);
  return problem ? Response.json({ error: problem }, { status: 422 }) : Response.json(await readSettings());
}
