import { neonConfig, Pool as NeonPool } from "@neondatabase/serverless";
import { drizzle as drizzleNeon, type NeonDatabase } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool as PgPool } from "pg";
import * as schema from "./schema";

export type Db = NeonDatabase<typeof schema>;

function isLocal(url: string): boolean {
  const host = new URL(url).hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "db";
}

function createDb(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  if (isLocal(url)) {
    // Plain Postgres (local dev / CI): node-postgres has the same query API.
    return drizzlePg({ client: new PgPool({ connectionString: url }), schema }) as unknown as Db;
  }
  // Neon over WebSocket: supports interactive transactions on Vercel.
  neonConfig.webSocketConstructor ??= globalThis.WebSocket;
  return drizzleNeon({ client: new NeonPool({ connectionString: url }), schema });
}

const globalForDb = globalThis as unknown as { __db?: Db };

/** Lazily created, reused across hot reloads and warm invocations. */
export function getDb(): Db {
  globalForDb.__db ??= createDb();
  return globalForDb.__db;
}

export { schema };
