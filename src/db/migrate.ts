import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { getDb } from "./index";

/** Apply anything new in /drizzle. Films still open and render in the browser if this fails; they are just not saved. */
export async function migrateDatabase() {
  try {
    await migrate(getDb(), { migrationsFolder: path.join(process.cwd(), "drizzle") });
  } catch (error) {
    console.error("The database could not be brought up to date.", error);
  }
}
