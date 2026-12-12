import * as path from "node:path";
import * as dotenv from "dotenv";
import postgres from "postgres";
import { parsePostgresUri } from "../src/lib/db/uri";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function verifyDatabase() {
  const rawUri =
    process.env.DIRECT_URL || process.env.DATABASE_URL || process.env.DBURI;
  if (!rawUri) {
    throw new Error("DBURI is missing.");
  }

  const parsed = parsePostgresUri(rawUri);
  const sql = postgres({
    host: parsed.host,
    port: parsed.port,
    username: parsed.username,
    password: parsed.password,
    database: parsed.database,
    ssl: parsed.ssl,
    max: 1,
  });

  try {
    const tables = await sql<
      Array<{ tablename: string; rowsecurity: boolean }>
    >`
      SELECT tablename, rowsecurity
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename IN (
          'profiles',
          'categories',
          'budgets',
          'transactions',
          'monthly_rollups',
          'knowledge_chunks',
          'ai_audit_logs'
        )
      ORDER BY tablename
    `;

    console.log("Verified Supabase PostgreSQL tables & RLS enforcement:");
    for (const t of tables) {
      console.log(`  - public.${t.tablename} (RLS=${t.rowsecurity})`);
      if (!t.rowsecurity) {
        throw new Error(`RLS is NOT enabled on public.${t.tablename}!`);
      }
    }

    const vecRows = await sql<
      Array<{ vectorInstalled: boolean }>
    >`
      SELECT EXISTS (
        SELECT 1 FROM pg_extension WHERE extname = 'vector'
      ) AS "vectorInstalled"
    `;
    const vectorInstalled = vecRows[0]?.vectorInstalled ?? false;
    console.log(`pgvector extension active: ${vectorInstalled}`);
  } finally {
    await sql.end();
  }
}

verifyDatabase().catch((err) => {
  console.error(err);
  process.exit(1);
});
