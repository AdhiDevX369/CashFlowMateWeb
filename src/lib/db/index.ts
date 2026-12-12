import "server-only";
import postgres from "postgres";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { getServerEnv } from "@/env";
import { parsePostgresUri } from "./uri";

type PgSqlClient = ReturnType<typeof postgres>;
type DrizzleDb = PostgresJsDatabase<typeof schema>;

declare global {
  // eslint-disable-next-line no-var
  var __cfmPgClient: PgSqlClient | undefined;
  // eslint-disable-next-line no-var
  var __cfmDrizzleDb: DrizzleDb | undefined;
}

function createPgClient(): PgSqlClient {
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
    prepare: false, // Required compatibility with Supabase Transaction Pooler (PgBouncer Port 6543)
  });
}

/**
 * Lazy singleton getter so `next build` ("Collecting page data") never evaluates
 * DBURI or opens TCP sockets at module import time on Vercel builders.
 */
export function getPgClient(): PgSqlClient {
  if (!globalThis.__cfmPgClient) {
    globalThis.__cfmPgClient = createPgClient();
  }
  return globalThis.__cfmPgClient;
}

export function getDb(): DrizzleDb {
  if (!globalThis.__cfmDrizzleDb) {
    globalThis.__cfmDrizzleDb = drizzle(getPgClient(), { schema });
  }
  return globalThis.__cfmDrizzleDb;
}

/**
 * Lazy callable & property-forwarding proxy for `pgClient` tagged-template SQL calls.
 */
export const pgClient: PgSqlClient = new Proxy(
  function lazyPgTarget() {} as unknown as PgSqlClient,
  {
    apply(_target, thisArg, argArray) {
      const client = getPgClient();
      return Reflect.apply(
        client as unknown as (...args: unknown[]) => unknown,
        thisArg,
        argArray
      );
    },
    get(_target, prop, receiver) {
      const client = getPgClient();
      const value = Reflect.get(client as object, prop, receiver);
      return typeof value === "function" ? value.bind(client) : value;
    },
  }
);

/**
 * Lazy property-forwarding proxy for Drizzle `db`.
 */
export const db: DrizzleDb = new Proxy({} as DrizzleDb, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance as object, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
