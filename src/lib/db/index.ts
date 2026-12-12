import "server-only";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { getServerEnv } from "@/env";
import { parsePostgresUri } from "./uri";

declare global {
  // eslint-disable-next-line no-var
  var __cfmPgClient: ReturnType<typeof postgres> | undefined;
}

function createPgClient() {
  const env = getServerEnv();
  const parsed = parsePostgresUri(env.DBURI);

  return postgres({
    host: parsed.host,
    port: parsed.port,
    username: parsed.username,
    password: parsed.password,
    database: parsed.database,
    ssl: parsed.ssl,
    max: process.env.NODE_ENV === "production" ? 5 : 3,
    idle_timeout: 20,
    connect_timeout: 15,
    prepare: false, // Required compatibility with Supabase Transaction Pooler (PgBouncer)
  });
}

export const pgClient = globalThis.__cfmPgClient ?? createPgClient();

if (process.env.NODE_ENV !== "production") {
  globalThis.__cfmPgClient = pgClient;
}

export const db = drizzle(pgClient, { schema });
