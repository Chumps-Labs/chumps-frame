import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// Kept on globalThis so hot reloads in development reuse one pool.
const shared = globalThis as typeof globalThis & { chumpsDb?: NodePgDatabase };

function connect(): NodePgDatabase {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");
  const pool = new Pool({ connectionString });
  // Without a listener, losing an idle connection would stop the whole server.
  pool.on("error", (error) => console.error("The database connection was lost.", error.message));
  return drizzle(pool);
}

/** Connects on first use, so the project builds without a database. */
export function getDb(): NodePgDatabase {
  return (shared.chumpsDb ??= connect());
}
