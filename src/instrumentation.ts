/** Runs once when the server starts. Brings the database up to date before the first request, when one is used. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.FRAME_STORE === "postgres") {
    const { migrateDatabase } = await import("./db/migrate");
    await migrateDatabase();
  }
}
