/** Runs once when the server starts. Brings the database up to date before the first request. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { migrateDatabase } = await import("./db/migrate");
  await migrateDatabase();
}
