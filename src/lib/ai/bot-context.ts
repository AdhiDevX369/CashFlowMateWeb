import "server-only";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { transactions } from "@/lib/db/schema";
import { formatCurrency } from "@/lib/finance/money";
import type { DashboardSnapshot } from "@/lib/finance/queries";

const SUB_HINT =
  /netflix|spotify|youtube|claude|canva|google\s*one|hbo|pickme|namecheap|subscription|premium|grok|openai|chatgpt|cursor|adobe|icloud|prime|disney|apple\s*music|microsoft\s*365|office\s*365/i;

export function looksLikeSubscription(title: string, description?: string | null) {
  return SUB_HINT.test(title) || (description ? SUB_HINT.test(description) : false);
}

export async function buildBotLedgerContext(
  userId: string,
  snapshot: DashboardSnapshot
) {
  const cur = snapshot.profile.preferredCurrency;
  const monthLabel = new Date(
    `${snapshot.periodStart}T12:00:00Z`
  ).toLocaleString("en", { month: "short", year: "numeric", timeZone: "UTC" });

  const txRows = await db
    .select({
      title: transactions.title,
      description: transactions.description,
      kind: transactions.kind,
      amountMinor: transactions.amountMinor,
      occurredAt: transactions.occurredAt,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        gte(transactions.occurredAt, snapshot.periodStart),
        lte(transactions.occurredAt, snapshot.periodEnd)
      )
    )
    .orderBy(desc(transactions.amountMinor))
    .limit(80);

  const expenses = txRows.filter((t) => t.kind === "expense");
  const topExpenses = expenses.slice(0, 8).map((t) => ({
    title: t.title,
    amount: formatCurrency(t.amountMinor, cur),
    date: t.occurredAt,
  }));

  const subRows = expenses.filter((t) =>
    looksLikeSubscription(t.title, t.description)
  );
  const subscriptionTotal = subRows.reduce((a, t) => a + t.amountMinor, 0n);
  const subscriptions = subRows.slice(0, 12).map((t) => ({
    title: t.title,
    amount: formatCurrency(t.amountMinor, cur),
    date: t.occurredAt,
  }));

  return {
    currency: cur,
    month: monthLabel,
    periodStart: snapshot.periodStart,
    periodEnd: snapshot.periodEnd,
    income: formatCurrency(BigInt(snapshot.summary.totalIncomeMinorStr), cur),
    spent: formatCurrency(BigInt(snapshot.summary.totalExpenseMinorStr), cur),
    net: formatCurrency(BigInt(snapshot.summary.netBalanceMinorStr), cur),
    budget: snapshot.summary.hasMasterBudget
      ? formatCurrency(BigInt(snapshot.summary.masterBudgetMinorStr), cur)
      : null,
    budgetUsedPct: snapshot.summary.budgetUtilizationPct,
    savingsRatePct: snapshot.summary.savingsRatePct,
    topCategories: snapshot.topCategories.slice(0, 5).map((c) => ({
      name: c.name,
      pct: c.percentage,
      amount: formatCurrency(BigInt(c.amountMinorStr), cur),
    })),
    topExpenses,
    subscriptions,
    subscriptionTotal: formatCurrency(subscriptionTotal, cur),
    subscriptionCount: subRows.length,
    txCount: txRows.length,
    topAlerts: snapshot.budgetAlerts.slice(0, 3).map((b) => ({
      name: b.name,
      usedPct: b.utilizationPct,
      left: formatCurrency(BigInt(b.remainingMinorStr), cur),
    })),
  };
}

export type BotLedgerContext = Awaited<ReturnType<typeof buildBotLedgerContext>>;
