import {
  pgTable,
  uuid,
  text,
  varchar,
  integer,
  bigint,
  boolean,
  date,
  char,
  timestamp,
  jsonb,
  customType,
  primaryKey,
  unique,
} from "drizzle-orm/pg-core";

const vector = customType<{
  data: number[];
  driverData: string;
  config: { dimensions: number };
}>({
  dataType(config) {
    return `vector(${config?.dimensions ?? 1536})`;
  },
  toDriver(value: number[]): string {
    return `[${value.join(",")}]`;
  },
  fromDriver(value: string): number[] {
    return value
      .replace(/^\[|\]$/g, "")
      .split(",")
      .filter(Boolean)
      .map(Number);
  },
});

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  email: text("email"),
  displayName: text("display_name").notNull().default("CashFlow Member"),
  preferredCurrency: varchar("preferred_currency", { length: 3 })
    .notNull()
    .default("LKR"),
  billingCycleDay: integer("billing_cycle_day").notNull().default(1),
  taxRateBps: integer("tax_rate_bps").notNull().default(0),
  aiConsentEnabled: boolean("ai_consent_enabled").notNull().default(false),
  aiConsentUpdatedAt: timestamp("ai_consent_updated_at", {
    withTimezone: true,
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull(),
    name: text("name").notNull(),
    kind: text("kind").$type<"income" | "expense">().notNull(),
    groupType: text("group_type")
      .$type<"personal" | "work" | "donation" | "investment" | "custom">()
      .notNull()
      .default("personal"),
    color: text("color").notNull().default("#3C8775"),
    icon: text("icon").notNull().default("wallet"),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [unique("categories_user_name_kind_uq").on(t.userId, t.name, t.kind)]
);

export const budgets = pgTable("budgets", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull(),
  categoryId: uuid("category_id").references(() => categories.id, {
    onDelete: "cascade",
  }),
  name: text("name").notNull().default("Monthly Master Budget"),
  amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull().default("LKR"),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  alertThresholdPct: integer("alert_threshold_pct").notNull().default(80),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull(),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    kind: text("kind").$type<"income" | "expense">().notNull(),
    status: text("status")
      .$type<"done" | "ongoing" | "pending">()
      .notNull()
      .default("done"),
    groupType: text("group_type")
      .$type<"personal" | "work" | "donation" | "investment" | "custom">()
      .notNull()
      .default("personal"),
    title: text("title").notNull(),
    description: text("description"),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("LKR"),
    occurredAt: date("occurred_at").notNull(),
    tags: text("tags").array().notNull().default([]),
    isRecurring: boolean("is_recurring").notNull().default(false),
    recurringInterval: text("recurring_interval").$type<
      "weekly" | "monthly" | "yearly" | null
    >(),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("transactions_user_idempotency_uq").on(t.userId, t.idempotencyKey),
  ]
);

export const monthlyRollups = pgTable(
  "monthly_rollups",
  {
    userId: uuid("user_id").notNull(),
    yearMonth: char("year_month", { length: 7 }).notNull(),
    incomeMinor: bigint("income_minor", { mode: "bigint" }).notNull(),
    expenseMinor: bigint("expense_minor", { mode: "bigint" }).notNull(),
    txCount: integer("tx_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.yearMonth] })]
);

export interface RetrievedSourceMeta {
  id: string;
  title: string;
  sourceType: string;
  vectorScore: number | null;
  ftsRank: number | null;
  rrfScore: number;
}

export const knowledgeChunks = pgTable("knowledge_chunks", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id"),
  sourceType: text("source_type")
    .$type<"monthly_summary" | "budget_rule" | "user_note" | "finance_guide">()
    .notNull(),
  sourceRef: text("source_ref").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  contentHash: text("content_hash").notNull(),
  embedding: vector("embedding", { dimensions: 1536 }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const aiAuditLogs = pgTable("ai_audit_logs", {
  traceId: uuid("trace_id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull(),
  promptVersion: text("prompt_version").notNull(),
  modelId: text("model_id").notNull(),
  queryRedacted: text("query_redacted").notNull(),
  piiRedactedCount: integer("pii_redacted_count").notNull().default(0),
  piiTypes: text("pii_types").array().notNull().default([]),
  retrievedSources: jsonb("retrieved_sources")
    .$type<RetrievedSourceMeta[]>()
    .notNull()
    .default([]),
  deterministicSnapshot: jsonb("deterministic_snapshot")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  responsePreview: text("response_preview"),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  latencyMs: integer("latency_ms").notNull().default(0),
  userFeedback: text("user_feedback").$type<"helpful" | "unhelpful" | null>(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
