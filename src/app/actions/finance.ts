"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  budgets,
  categories,
  profiles,
  transactions,
  knowledgeChunks,
  aiAuditLogs,
} from "@/lib/db/schema";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import { parseMajorToMinor } from "@/lib/finance/money";
import {
  upsertTransactionSchema,
  upsertBudgetSchema,
  createCategorySchema,
  updateProfileSettingsSchema,
  createKnowledgeNoteSchema,
} from "@/lib/finance/validation";
import {
  ensureUserWorkspace,
  computeCurrentBillingWindow,
} from "@/lib/finance/queries";
import { createHash } from "node:crypto";
import { redactPii } from "@/lib/ai/pii-redactor";
import { polishImportTitles } from "@/lib/ai/polish-titles";
import { humanizeImportTitle } from "@/lib/finance/humanize-title";
import { refreshUserAiKnowledge } from "@/lib/ai/rag-engine";

export interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

function revalidateFinanceViews() {
  revalidatePath("/dashboard");
  revalidatePath("/budgets");
  revalidatePath("/transactions");
  revalidatePath("/reports");
  revalidatePath("/advisor");
  revalidatePath("/settings");
}

async function refreshAiAfterMoneyChange(user: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}) {
  try {
    await refreshUserAiKnowledge(user);
  } catch {
    // Money write still succeeds if AI sync is unavailable
  }
}

export async function upsertTransactionAction(
  rawInput: unknown
): Promise<ActionResult> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };

  const parsed = upsertTransactionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || "Invalid transaction data.",
    };
  }

  const profile = await ensureUserWorkspace(user);
  const data = parsed.data;
  const amountMinor = parseMajorToMinor(data.amountMajor);
  const categoryId =
    data.categoryId && data.categoryId.length > 0 ? data.categoryId : null;

  try {
    if (data.id) {
      await db
        .update(transactions)
        .set({
          title: data.title,
          description: data.description || null,
          amountMinor,
          kind: data.kind,
          status: data.status,
          groupType: data.groupType,
          categoryId,
          occurredAt: data.occurredAt,
          isRecurring: data.isRecurring,
          recurringInterval: data.isRecurring
            ? (data.recurringInterval ?? "monthly")
            : null,
          updatedAt: new Date(),
        })
        .where(
          and(eq(transactions.id, data.id), eq(transactions.userId, user.id))
        );
    } else {
      await db
        .insert(transactions)
        .values({
          userId: user.id,
          title: data.title,
          description: data.description || null,
          amountMinor,
          currency: profile.preferredCurrency,
          kind: data.kind,
          status: data.status,
          groupType: data.groupType,
          categoryId,
          occurredAt: data.occurredAt,
          isRecurring: data.isRecurring,
          recurringInterval: data.isRecurring
            ? (data.recurringInterval ?? "monthly")
            : null,
          idempotencyKey: data.idempotencyKey || null,
        })
        .onConflictDoNothing({
          target: [transactions.userId, transactions.idempotencyKey],
        });
    }

    revalidateFinanceViews();
    await refreshAiAfterMoneyChange(user);
    return {
      ok: true,
      message: data.id ? "Transaction updated." : "Transaction recorded.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to save transaction.",
    };
  }
}

export async function deleteTransactionAction(
  txId: string
): Promise<ActionResult> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };
  if (!/^[0-9a-fA-F-]{36}$/.test(txId)) {
    return { ok: false, error: "Invalid transaction ID." };
  }

  await db
    .delete(transactions)
    .where(and(eq(transactions.id, txId), eq(transactions.userId, user.id)));

  revalidateFinanceViews();
  await refreshAiAfterMoneyChange(user);
  return { ok: true, message: "Transaction deleted." };
}

const importRowSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  amountMajor: z
    .string()
    .trim()
    .regex(/^\d+(?:\.\d{1,2})?$/),
  kind: z.enum(["income", "expense"]),
  categoryName: z.string().trim().max(50).optional().nullable(),
  occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/** AI + deterministic polish for import preview titles. */
export async function polishImportTitlesAction(
  titles: unknown
): Promise<{ ok: true; map: Record<string, string> } | ActionResult> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };
  if (!Array.isArray(titles)) return { ok: false, error: "Invalid titles." };

  const list = titles
    .map((t) => String(t ?? "").trim())
    .filter((t) => t.length > 0)
    .slice(0, 500);

  const polished = await polishImportTitles(list);
  return { ok: true, map: Object.fromEntries(polished) };
}

/**
 * Rename existing ledger titles (old imports / bank memos) via AI polish.
 * Original memo is kept in description when empty.
 */
export async function renameExistingTransactionTitlesAction(): Promise<
  ActionResult & { renamed?: number }
> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };

  const rows = await db
    .select({
      id: transactions.id,
      title: transactions.title,
      description: transactions.description,
    })
    .from(transactions)
    .where(eq(transactions.userId, user.id))
    .limit(500);

  if (rows.length === 0) {
    return { ok: true, renamed: 0, message: "No transactions to rename." };
  }

  const needsWork = rows.filter((r) => {
    const t = r.title;
    return (
      t.length > 28 ||
      /a\/c|bank|plc|incl\.?\s*fee|…|\.{3}\d|people'?s pay|mobile reload|credit card payment/i.test(
        t
      )
    );
  });

  if (needsWork.length === 0) {
    return {
      ok: true,
      renamed: 0,
      message: "Titles already look clean.",
    };
  }

  const polished = await polishImportTitles(needsWork.map((r) => r.title));
  let renamed = 0;

  for (const row of needsWork) {
    const next = (polished.get(row.title) || "").trim().slice(0, 120);
    if (!next || next === row.title) continue;

    await db
      .update(transactions)
      .set({
        title: next,
        description: row.description?.trim()
          ? row.description
          : row.title.slice(0, 500),
        updatedAt: new Date(),
      })
      .where(
        and(eq(transactions.id, row.id), eq(transactions.userId, user.id))
      );
    renamed += 1;
  }

  revalidateFinanceViews();
  await refreshAiAfterMoneyChange(user);

  return {
    ok: true,
    renamed,
    message:
      renamed > 0
        ? `Renamed ${renamed} old transaction title${renamed === 1 ? "" : "s"}.`
        : "No titles needed changes.",
  };
}

export async function importTransactionsAction(
  rawRows: unknown
): Promise<ActionResult & { imported?: number; skipped?: number }> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };

  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return { ok: false, error: "No rows to import." };
  }
  if (rawRows.length > 500) {
    return { ok: false, error: "Max 500 rows per import." };
  }

  const profile = await ensureUserWorkspace(user);
  const userCats = await db
    .select()
    .from(categories)
    .where(eq(categories.userId, user.id));

  const catByKey = new Map(
    userCats.map((c) => [`${c.kind}:${c.name.trim().toLowerCase()}`, c])
  );
  const catByName = new Map(
    userCats.map((c) => [c.name.trim().toLowerCase(), c])
  );

  const resolveCategory = (
    name: string | null | undefined,
    kind: "income" | "expense"
  ): string | null => {
    if (!name?.trim()) return null;
    const raw = name.trim();
    const lower = raw.toLowerCase();
    const keyed = catByKey.get(`${kind}:${lower}`);
    if (keyed) return keyed.id;
    const exact = catByName.get(lower);
    if (exact) return exact.id;
    // substring soft match (Entertainment → Entertainment & Leisure)
    const soft = userCats.find(
      (c) =>
        c.kind === kind &&
        (c.name.toLowerCase().includes(lower) ||
          lower.includes(c.name.toLowerCase().split("&")[0]!.trim()))
    );
    return soft?.id ?? null;
  };

  let imported = 0;
  let skipped = 0;

  type ParsedImportRow = {
    originalTitle: string;
    title: string;
    description: string | null;
    amountMinor: bigint;
    kind: "income" | "expense";
    categoryId: string | null;
    categoryName: string | null;
    occurredAt: string;
    amountMajor: string;
  };

  const parsedRows: ParsedImportRow[] = [];

  for (const raw of rawRows) {
    const parsed = importRowSchema.safeParse(raw);
    if (!parsed.success) {
      skipped += 1;
      continue;
    }
    const row = parsed.data;
    let amountMinor: bigint;
    try {
      amountMinor = parseMajorToMinor(row.amountMajor);
    } catch {
      skipped += 1;
      continue;
    }
    if (amountMinor <= 0n) {
      skipped += 1;
      continue;
    }

    const catName = row.categoryName?.trim() || null;
    const categoryId = resolveCategory(catName, row.kind);
    const originalTitle = row.title.trim();

    parsedRows.push({
      originalTitle,
      title: humanizeImportTitle(originalTitle),
      description: row.description || null,
      amountMinor,
      kind: row.kind,
      categoryId,
      categoryName: catName,
      occurredAt: row.occurredAt,
      amountMajor: row.amountMajor,
    });
  }

  // AI polish titles (batch); falls back to deterministic humanize
  const polishedMap = await polishImportTitles(
    parsedRows.map((r) => r.originalTitle)
  );

  const batch: Array<{
    userId: string;
    title: string;
    description: string | null;
    amountMinor: bigint;
    currency: string;
    kind: "income" | "expense";
    status: "done";
    groupType: "personal" | "work" | "donation" | "investment" | "custom";
    categoryId: string | null;
    occurredAt: string;
    isRecurring: boolean;
    recurringInterval: null;
    idempotencyKey: string;
  }> = [];

  for (const row of parsedRows) {
    const polished =
      polishedMap.get(row.originalTitle) || humanizeImportTitle(row.originalTitle);
    const description =
      row.description ||
      (polished !== row.originalTitle ? row.originalTitle.slice(0, 500) : null);

    // Idempotency on original memo so re-import after polish still dedupes
    const idempotencyKey = createHash("sha256")
      .update(
        [
          user.id,
          row.occurredAt,
          row.originalTitle.toLowerCase(),
          row.kind,
          row.amountMajor,
          row.categoryName || "",
        ].join("|")
      )
      .digest("hex")
      .slice(0, 40);

    batch.push({
      userId: user.id,
      title: polished.slice(0, 120),
      description,
      amountMinor: row.amountMinor,
      currency: profile.preferredCurrency,
      kind: row.kind,
      status: "done",
      groupType: "personal",
      categoryId: row.categoryId,
      occurredAt: row.occurredAt,
      isRecurring: false,
      recurringInterval: null,
      idempotencyKey,
    });
  }

  if (batch.length === 0) {
    return {
      ok: false,
      error: "No valid rows to import.",
      imported: 0,
      skipped,
    };
  }

  try {
    const CHUNK = 100;
    for (let i = 0; i < batch.length; i += CHUNK) {
      const slice = batch.slice(i, i + CHUNK);
      await db
        .insert(transactions)
        .values(slice)
        .onConflictDoNothing({
          target: [transactions.userId, transactions.idempotencyKey],
        });
      imported += slice.length;
    }

    revalidateFinanceViews();

    await refreshAiAfterMoneyChange(user);

    return {
      ok: true,
      imported,
      skipped,
      message: `Imported ${imported} transaction${imported === 1 ? "" : "s"} with readable titles${
        skipped ? ` · skipped ${skipped}` : ""
      }. AI knowledge updated.`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Import failed.",
      imported,
      skipped,
    };
  }
}

export async function upsertBudgetAction(
  rawInput: unknown
): Promise<ActionResult> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };

  const parsed = upsertBudgetSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || "Invalid budget input.",
    };
  }

  const profile = await ensureUserWorkspace(user);
  const data = parsed.data;
  const amountMinor = parseMajorToMinor(data.amountMajor);
  const categoryId =
    data.categoryId && data.categoryId.length > 0 ? data.categoryId : null;

  if (data.id) {
    await db
      .update(budgets)
      .set({
        name: data.name,
        categoryId,
        amountMinor,
        periodStart: data.periodStart,
        periodEnd: data.periodEnd,
        alertThresholdPct: data.alertThresholdPct,
        notes: data.notes || null,
        updatedAt: new Date(),
      })
      .where(and(eq(budgets.id, data.id), eq(budgets.userId, user.id)));
  } else {
    await db.insert(budgets).values({
      userId: user.id,
      name: data.name,
      categoryId,
      amountMinor,
      currency: profile.preferredCurrency,
      periodStart: data.periodStart,
      periodEnd: data.periodEnd,
      alertThresholdPct: data.alertThresholdPct,
      notes: data.notes || null,
    });
  }

  revalidateFinanceViews();
  return { ok: true, message: data.id ? "Budget updated." : "Budget created." };
}

export async function deleteBudgetAction(
  budgetId: string
): Promise<ActionResult> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };
  if (!/^[0-9a-fA-F-]{36}$/.test(budgetId)) {
    return { ok: false, error: "Invalid budget ID." };
  }

  await db
    .delete(budgets)
    .where(and(eq(budgets.id, budgetId), eq(budgets.userId, user.id)));

  revalidateFinanceViews();
  return { ok: true, message: "Budget removed." };
}

export async function createCategoryAction(
  rawInput: unknown
): Promise<ActionResult> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };

  const parsed = createCategorySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || "Invalid category details.",
    };
  }

  await db
    .insert(categories)
    .values({
      userId: user.id,
      name: parsed.data.name,
      kind: parsed.data.kind,
      groupType: parsed.data.groupType,
      color: parsed.data.color,
      icon: parsed.data.icon,
    })
    .onConflictDoNothing();

  revalidateFinanceViews();
  return { ok: true, message: "Category created." };
}

export async function updateProfileSettingsAction(
  rawInput: unknown
): Promise<ActionResult> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };

  const parsed = updateProfileSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || "Invalid settings.",
    };
  }

  await ensureUserWorkspace(user);
  const taxRateBps = Math.round(parsed.data.taxRatePct * 100);

  await db
    .update(profiles)
    .set({
      displayName: parsed.data.displayName,
      preferredCurrency: parsed.data.preferredCurrency,
      billingCycleDay: parsed.data.billingCycleDay,
      taxRateBps,
      aiConsentEnabled: parsed.data.aiConsentEnabled,
      aiConsentUpdatedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, user.id));

  revalidateFinanceViews();
  return { ok: true, message: "Workspace settings saved." };
}

export async function addFinancialKnowledgeNoteAction(
  rawInput: unknown
): Promise<ActionResult> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };

  const parsed = createKnowledgeNoteSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || "Invalid note.",
    };
  }

  // Scrub PII prior to indexing into RAG store
  const scrubbedTitle = redactPii(parsed.data.title);
  const scrubbedBody = redactPii(parsed.data.content);
  const hash = createHash("sha256")
    .update(`${scrubbedTitle.redactedText}::${scrubbedBody.redactedText}`)
    .digest("hex");

  await db.insert(knowledgeChunks).values({
    userId: user.id,
    sourceType: "user_note",
    sourceRef: `note-${Date.now()}`,
    title: scrubbedTitle.redactedText,
    content: scrubbedBody.redactedText,
    contentHash: hash,
  });

  revalidateFinanceViews();
  return {
    ok: true,
    message: "Financial goal/note added to your private RAG memory.",
  };
}

export async function deleteKnowledgeNoteAction(
  chunkId: string
): Promise<ActionResult> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };

  await db
    .delete(knowledgeChunks)
    .where(
      and(
        eq(knowledgeChunks.id, chunkId),
        eq(knowledgeChunks.userId, user.id)
      )
    );

  revalidateFinanceViews();
  return { ok: true, message: "Note deleted." };
}

export async function purgeAiFootprintAction(): Promise<ActionResult> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };

  await Promise.all([
    db.delete(aiAuditLogs).where(eq(aiAuditLogs.userId, user.id)),
    db.delete(knowledgeChunks).where(eq(knowledgeChunks.userId, user.id)),
  ]);

  revalidateFinanceViews();
  return {
    ok: true,
    message:
      "All AI audit traces, private RAG notes, and vector embeddings have been permanently erased.",
  };
}

export async function submitAiFeedbackAction(
  traceId: string,
  feedback: "helpful" | "unhelpful"
): Promise<ActionResult> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };

  await db
    .update(aiAuditLogs)
    .set({ userFeedback: feedback })
    .where(
      and(eq(aiAuditLogs.traceId, traceId), eq(aiAuditLogs.userId, user.id))
    );

  revalidatePath("/advisor");
  return { ok: true };
}

/**
 * Seeds a realistic dynamic starter dataset (budgets + income + expenses across dates)
 * for the authenticated user so they can test analytics, reports, and RAG immediately.
 */
export async function seedSampleDatasetAction(): Promise<ActionResult> {
  const user = await requireAuthenticatedUser();
  if (!user) return { ok: false, error: "Authentication required." };

  const profile = await ensureUserWorkspace(user);
  const { periodStart, periodEnd } = computeCurrentBillingWindow(
    profile.billingCycleDay
  );

  const userCats = await db
    .select()
    .from(categories)
    .where(eq(categories.userId, user.id));

  const findCat = (keyword: string) =>
    userCats.find((c) => c.name.toLowerCase().includes(keyword))?.id ?? null;

  const today = new Date();
  const daysAgo = (n: number) => {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - n);
    const iso = d.toISOString().slice(0, 10);
    return iso < periodStart ? periodStart : iso;
  };

  await db
    .insert(budgets)
    .values({
      userId: user.id,
      categoryId: null,
      name: "Monthly Master Budget",
      amountMinor: 35000000n, // 350,000.00
      currency: profile.preferredCurrency,
      periodStart,
      periodEnd,
      alertThresholdPct: 80,
      notes: "Target 25%+ savings rate this cycle",
    })
    .onConflictDoNothing();

  const foodCat = findCat("food");
  if (foodCat) {
    await db
      .insert(budgets)
      .values({
        userId: user.id,
        categoryId: foodCat,
        name: "Groceries & Dining Cap",
        amountMinor: 6000000n, // 60,000.00
        currency: profile.preferredCurrency,
        periodStart,
        periodEnd,
        alertThresholdPct: 80,
      })
      .onConflictDoNothing();
  }

  const sampleTxs: Array<{
    key: string;
    title: string;
    desc: string;
    kind: "income" | "expense";
    status: "done" | "ongoing" | "pending";
    group: "personal" | "work" | "donation";
    catId: string | null;
    amountMinor: bigint;
    date: string;
    recurring?: boolean;
  }> = [
    {
      key: `seed-salary-${periodStart}`,
      title: "Primary Monthly Salary",
      desc: "Direct payroll deposit",
      kind: "income",
      status: "done",
      group: "work",
      catId: findCat("salary"),
      amountMinor: 38000000n,
      date: periodStart,
      recurring: true,
    },
    {
      key: `seed-freelance-${periodStart}`,
      title: "Web App Consulting Milestone",
      desc: "Client sprint invoice settlement",
      kind: "income",
      status: "done",
      group: "work",
      catId: findCat("freelance"),
      amountMinor: 12000000n,
      date: daysAgo(9),
    },
    {
      key: `seed-housing-${periodStart}`,
      title: "Apartment Rent & Fiber Internet",
      desc: "Monthly recurring housing & broadband",
      kind: "expense",
      status: "done",
      group: "personal",
      catId: findCat("housing"),
      amountMinor: 8500000n,
      date: daysAgo(11),
      recurring: true,
    },
    {
      key: `seed-groceries-1-${periodStart}`,
      title: "Weekly Supermarket Groceries",
      desc: "Fresh produce and household staples",
      kind: "expense",
      status: "done",
      group: "personal",
      catId: foodCat,
      amountMinor: 2450000n,
      date: daysAgo(8),
    },
    {
      key: `seed-work-equip-${periodStart}`,
      title: "Cloud Infrastructure & Dev Tooling",
      desc: "Workspace hosting, domains, and API credits",
      kind: "expense",
      status: "ongoing",
      group: "work",
      catId: findCat("work"),
      amountMinor: 4200000n,
      date: daysAgo(5),
      recurring: true,
    },
    {
      key: `seed-transport-${periodStart}`,
      title: "Fuel & Ride-Hail Commutes",
      desc: "City travel and client visits",
      kind: "expense",
      status: "done",
      group: "personal",
      catId: findCat("transport"),
      amountMinor: 1850000n,
      date: daysAgo(4),
    },
    {
      key: `seed-groceries-2-${periodStart}`,
      title: "Family Dinner & Weekend Groceries",
      desc: "Grocery restock and dining",
      kind: "expense",
      status: "done",
      group: "personal",
      catId: foodCat,
      amountMinor: 2650000n,
      date: daysAgo(2),
    },
    {
      key: `seed-donation-${periodStart}`,
      title: "Community Scholarship Fund",
      desc: "Monthly educational charity contribution",
      kind: "expense",
      status: "done",
      group: "donation",
      catId: findCat("donation"),
      amountMinor: 1500000n,
      date: daysAgo(1),
    },
    {
      key: `seed-pending-equip-${periodStart}`,
      title: "Ergonomic Monitor Upgrade",
      desc: "Scheduled work equipment invoice",
      kind: "expense",
      status: "pending",
      group: "work",
      catId: findCat("work"),
      amountMinor: 5500000n,
      date: daysAgo(0),
    },
  ];

  await db
    .insert(transactions)
    .values(
      sampleTxs.map((t) => ({
        userId: user.id,
        categoryId: t.catId,
        kind: t.kind,
        status: t.status,
        groupType: t.group,
        title: t.title,
        description: t.desc,
        amountMinor: t.amountMinor,
        currency: profile.preferredCurrency,
        occurredAt: t.date,
        isRecurring: Boolean(t.recurring),
        recurringInterval: t.recurring ? ("monthly" as const) : null,
        idempotencyKey: t.key,
      }))
    )
    .onConflictDoNothing({
      target: [transactions.userId, transactions.idempotencyKey],
    });

  revalidateFinanceViews();
  await refreshAiAfterMoneyChange(user);
  return {
    ok: true,
    message: "Sample dynamic budgets and transactions loaded!",
  };
}
