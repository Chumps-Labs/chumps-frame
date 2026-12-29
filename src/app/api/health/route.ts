import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { usesDatabase } from "@/server/films";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!usesDatabase()) return Response.json({ ok: true, films: "files" });
  try {
    await getDb().execute(sql`select 1`);
    return Response.json({ ok: true, films: "postgres" });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
