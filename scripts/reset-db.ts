import * as path from "node:path";
import * as dotenv from "dotenv";
import postgres from "postgres";
import { parsePostgresUri } from "../src/lib/db/uri";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

const CFM_TABLES = [
  "ai_audit_logs",
  "knowledge_chunks",
  "monthly_rollups",
  "transactions",
  "budgets",
  "categories",
  "profiles",
];

async function main() {
  const inspectOnly = process.argv.includes("--inspect");
  const rawUri =
    process.env.DIRECT_URL || process.env.DATABASE_URL || process.env.DBURI;
  if (!rawUri) {
    throw new Error("Missing DBURI / DATABASE_URL.");
  }

  const parsed = parsePostgresUri(rawUri);
  const sql = postgres({
    host: parsed.host,
    port: parsed.port,
    username: parsed.username,
    password: parsed.password,
    database: parsed.database,
    ssl: parsed.ssl,
    prepare: false,
    max: 1,
  });

  try {
    const pubTables = await sql<Array<{ tablename: string }>>`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `;

    console.log("Current public schema tables:");
    for (const row of pubTables) {
      const cntRows = await sql.unsafe<Array<{ c: number }>>(
        `SELECT COUNT(*)::int AS c FROM public."${row.tablename}"`
      );
      console.log(`  - public.${row.tablename}: ${cntRows[0]?.c ?? 0} row(s)`);
    }

    const authRows = await sql<Array<{ c: number }>>`
      SELECT COUNT(*)::int AS c FROM auth.users
    `;
    console.log(`  - auth.users: ${authRows[0]?.c ?? 0} user(s)`);

    if (inspectOnly) {
      return;
    }

    // Drop any non-CashFlowMate legacy tables in public schema if present
    const extraTables = pubTables
      .map((t) => t.tablename)
      .filter((name) => !CFM_TABLES.includes(name));

    for (const extra of extraTables) {
      console.log(`Dropping legacy/unused table public."${extra}"...`);
      await sql.unsafe(`DROP TABLE IF EXISTS public."${extra}" CASCADE`);
    }

    // Wipe all data from CashFlowMate tables and auth.users so DB starts 100% fresh
    console.log("Clearing all existing records from CashFlowMate tables and auth.users...");
    await sql`
      TRUNCATE TABLE
        public.ai_audit_logs,
        public.knowledge_chunks,
        public.monthly_rollups,
        public.transactions,
        public.budgets,
        public.categories,
        public.profiles
      RESTART IDENTITY CASCADE
    `;

    await sql`DELETE FROM auth.users`;

    // Re-seed ONLY the 5 global read-only RAG finance playbook guides (no user data)
    await sql`
      INSERT INTO public.knowledge_chunks (user_id, source_type, source_ref, title, content, content_hash)
      VALUES
        (
          NULL,
          'finance_guide',
          'guide-50-30-20',
          '50/30/20 Dynamic Budgeting Framework',
          'The 50/30/20 framework allocates net monthly income into three buckets: 50% for Needs (housing, utilities, groceries, essential transport), 30% for Wants (dining out, entertainment, non-essential upgrades), and 20% for Savings, Emergency Reserves, and Debt Repayment. In high-inflation periods, adjusting to 60/20/20 preserves savings discipline while covering essential costs.',
          encode(digest('guide-50-30-20-v1', 'sha256'), 'hex')
        ),
        (
          NULL,
          'finance_guide',
          'guide-emergency-fund',
          'Emergency Fund & Liquidity Buffer Rule',
          'Maintain 3 to 6 months of essential living expenses (Needs + recurring obligations) in a liquid, low-risk account before taking volatile financial risks. Freelancers and variable-income professionals should target 6 months of baseline expenses to smooth cash-flow dips.',
          encode(digest('guide-emergency-fund-v1', 'sha256'), 'hex')
        ),
        (
          NULL,
          'finance_guide',
          'guide-burn-rate',
          'Burn Rate Velocity & 80% Early Alert Rule',
          'Budget overruns happen when daily burn-rate velocity exceeds the elapsed time ratio of a budget cycle. For example, if 80% of a monthly budget is consumed by day 15 (50% of the cycle), projected month-end spend is 160% of budget. Pausing discretionary spending when hitting the 80% alert threshold prevents deficits.',
          encode(digest('guide-burn-rate-v1', 'sha256'), 'hex')
        ),
        (
          NULL,
          'finance_guide',
          'guide-work-vs-personal',
          'Separating Work, Personal, and Tax Reserves',
          'Always tag business or freelance operating expenses separately from personal lifestyle spending. When tax or deduction obligations apply, set aside the configured tax percentage from gross income immediately upon receipt so net available balance reflects true spendable cash.',
          encode(digest('guide-work-vs-personal-v1', 'sha256'), 'hex')
        ),
        (
          NULL,
          'finance_guide',
          'guide-recurring-audit',
          'Recurring Expense & Pending Obligation Audit',
          'Review recurring subscriptions and pending obligations at the start of every billing cycle. Pending expenses reduce true free cash flow even before cash leaves the account, so treat high-certainty pending bills as committed funds when planning discretionary purchases.',
          encode(digest('guide-recurring-audit-v1', 'sha256'), 'hex')
        )
      ON CONFLICT (user_id, source_type, source_ref) DO NOTHING
    `;

    console.log("Database cleanup complete! All user records & legacy tables removed.");
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
