import * as fs from "node:fs";
import * as path from "node:path";
import * as dotenv from "dotenv";
import postgres from "postgres";
import { parsePostgresUri } from "../src/lib/db/uri";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function runMigrations() {
  const rawUri =
    process.env.DIRECT_URL || process.env.DATABASE_URL || process.env.DBURI;

  if (!rawUri) {
    console.error("Missing DBURI / DATABASE_URL / DIRECT_URL in environment.");
    process.exit(1);
  }

  const parsed = parsePostgresUri(rawUri);
  console.log(
    `Connecting to PostgreSQL host=${parsed.host}:${parsed.port} db=${parsed.database}...`
  );

  const sql = postgres({
    host: parsed.host,
    port: parsed.port,
    username: parsed.username,
    password: parsed.password,
    database: parsed.database,
    ssl: parsed.ssl,
    max: 1,
    connect_timeout: 20,
  });

  try {
    const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const fullPath = path.join(migrationsDir, file);
      const migrationSql = fs.readFileSync(fullPath, "utf8");
      console.log(`Applying migration: ${file}...`);
      await sql.unsafe(migrationSql);
      console.log(`Applied ${file} successfully.`);
    }

    const countRows = await sql<Array<{ count: number }>>`
      SELECT COUNT(*)::int AS count FROM public.knowledge_chunks WHERE user_id IS NULL
    `;
    const count = countRows[0]?.count ?? 0;
    console.log(
      `Migration complete! Verified ${count} global RAG finance guide chunks in public.knowledge_chunks.`
    );
  } finally {
    await sql.end();
  }
}

runMigrations().catch((err) => {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
