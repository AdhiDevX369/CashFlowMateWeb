import "server-only";
import { cache } from "react";
import { and, desc, eq, gte, lte, or, lt, ilike, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  profiles,
  categories,
  budgets,
  transactions,
  monthlyRollups,
} from "@/lib/db/schema";
import {
  PrefixSumSeries,
  detectSpendingAnomalies,
  selectTopK,
  encodeKeysetCursor,
  decodeKeysetCursor,
  type DailyCashflowPoint,
} from "@/lib/dsa/algorithms";
import {
  computeBasisPointsMinor,
  computeUtilizationPct,
  minorToMajorString,
} from "./money";

export interface UserWorkspaceProfile {
  id: string;
  email: string | null;
  displayName: string;
  preferredCurrency: string;
  billingCycleDay: number;
  taxRateBps: number;
  aiConsentEnabled: boolean;
}

export interface CategoryDTO {
  id: string;
  name: string;
  kind: "income" | "expense";
  groupType: "personal" | "work" | "donation" | "investment" | "custom";
  color: string;
  icon: string;
}

export interface TransactionDTO {
  id: string;
  title: string;
  description: string | null;
  kind: "income" | "expense";
  status: "done" | "ongoing" | "pending";
  groupType: "personal" | "work" | "donation" | "investment" | "custom";
  categoryId: string | null;
  categoryName: string;
  categoryColor: string;
  amountMinorStr: string;
  amountMajorStr: string;
  currency: string;
  occurredAt: string;
  isRecurring: boolean;
  recurringInterval: "weekly" | "monthly" | "yearly" | null;
}

export interface BudgetStatusDTO {
  id: string;
  name: string;
  categoryId: string | null;
  categoryName: string;
  categoryColor: string;
  limitMinorStr: string;
  spentMinorStr: string;
  remainingMinorStr: string;
  utilizationPct: number;
  alertThresholdPct: number;
  periodStart: string;
  periodEnd: string;
  isOverThreshold: boolean;
  isExceeded: boolean;
  notes: string | null;
}

export interface DashboardSnapshot {
  profile: UserWorkspaceProfile;
  periodStart: string;
  periodEnd: string;
  summary: {
    masterBudgetMinorStr: string;
    hasMasterBudget: boolean;
    totalIncomeMinorStr: string;
    totalExpenseMinorStr: string;
    pendingExpenseMinorStr: string;
    taxReserveMinorStr: string;
    netBalanceMinorStr: string;
    availableBudgetMinorStr: string;
    budgetUtilizationPct: number;
    savingsRatePct: number;
    dailyBurn7dMinorStr: string;
    dailyBurn30dMinorStr: string;
  };
  dailySeries: Array<{
    date: string;
    incomeMajor: number;
    expenseMajor: number;
    cumulativeNetMajor: number;
  }>;
  groupBreakdown: Array<{
    groupType: string;
    amountMinorStr: string;
    percentage: number;
  }>;
  topCategories: Array<{
    categoryId: string;
    name: string;
    color: string;
    amountMinorStr: string;
    percentage: number;
    txCount: number;
  }>;
  budgetAlerts: BudgetStatusDTO[];
  anomalies: Array<{
    date: string;
    expenseMinorStr: string;
    rollingMeanMinorStr: string;
    zScore: number;
  }>;
  recentTransactions: TransactionDTO[];
  categories: CategoryDTO[];
  monthlyHistory: Array<{
    yearMonth: string;
    incomeMajor: number;
    expenseMajor: number;
    txCount: number;
  }>;
}

const DEFAULT_CATEGORIES: Array<{
  name: string;
  kind: "income" | "expense";
  groupType: "personal" | "work" | "donation" | "investment" | "custom";
  color: string;
  icon: string;
}> = [
  {
    name: "Salary & Payroll",
    kind: "income",
    groupType: "work",
    color: "#16a34a",
    icon: "briefcase",
  },
  {
    name: "Freelance & Business",
    kind: "income",
    groupType: "work",
    color: "#0d9488",
    icon: "trending-up",
  },
  {
    name: "Food & Groceries",
    kind: "expense",
    groupType: "personal",
    color: "#3C8775",
    icon: "utensils",
  },
  {
    name: "Transportation",
    kind: "expense",
    groupType: "personal",
    color: "#f59e0b",
    icon: "car",
  },
  {
    name: "Housing & Utilities",
    kind: "expense",
    groupType: "personal",
    color: "#2563eb",
    icon: "home",
  },
  {
    name: "Work & Equipment",
    kind: "expense",
    groupType: "work",
    color: "#7c3aed",
    icon: "laptop",
  },
  {
    name: "Entertainment & Leisure",
    kind: "expense",
    groupType: "personal",
    color: "#ec4899",
    icon: "sparkles",
  },
  {
    name: "Donations & Charity",
    kind: "expense",
    groupType: "donation",
    color: "#dc2626",
    icon: "heart",
  },
];

const ensureUserWorkspaceCached = cache(async function ensureUserWorkspaceCached(
  userId: string,
  email: string | null,
  displayNameHint: string
): Promise<UserWorkspaceProfile> {
  const existing = await db.query.profiles.findFirst({
    where: eq(profiles.id, userId),
  });

  if (!existing) {
    await db
      .insert(profiles)
      .values({
        id: userId,
        email,
        displayName: displayNameHint || "CashFlow Member",
        preferredCurrency:
          process.env.NEXT_PUBLIC_DEFAULT_CURRENCY?.slice(0, 3).toUpperCase() ||
          "LKR",
      })
      .onConflictDoNothing();
  }

  const existingCats = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.userId, userId))
    .limit(1);

  if (existingCats.length === 0) {
    await db
      .insert(categories)
      .values(
        DEFAULT_CATEGORIES.map((c) => ({
          userId,
          name: c.name,
          kind: c.kind,
          groupType: c.groupType,
          color: c.color,
          icon: c.icon,
        }))
      )
      .onConflictDoNothing();
  }

  const profile = await db.query.profiles.findFirst({
    where: eq(profiles.id, userId),
  });

  return {
    id: userId,
    email: profile?.email ?? email,
    displayName: profile?.displayName ?? "CashFlow Member",
    preferredCurrency: profile?.preferredCurrency ?? "LKR",
    billingCycleDay: profile?.billingCycleDay ?? 1,
    taxRateBps: profile?.taxRateBps ?? 0,
    aiConsentEnabled: profile?.aiConsentEnabled ?? false,
  };
});

export async function ensureUserWorkspace(authUser: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): Promise<UserWorkspaceProfile> {
  const metaName =
    typeof authUser.user_metadata?.display_name === "string"
      ? authUser.user_metadata.display_name
      : typeof authUser.user_metadata?.full_name === "string"
        ? authUser.user_metadata.full_name
        : authUser.email?.split("@")[0] || "CashFlow Member";

  return ensureUserWorkspaceCached(
    authUser.id,
    authUser.email ?? null,
    metaName
  );
}

export function computeCurrentBillingWindow(
  billingCycleDay = 1,
  refDate = new Date()
): { periodStart: string; periodEnd: string } {
  const year = refDate.getUTCFullYear();
  const month = refDate.getUTCMonth();
  const day = refDate.getUTCDate();
  const cycleDay = Math.max(1, Math.min(28, billingCycleDay));

  const start =
    day >= cycleDay
      ? new Date(Date.UTC(year, month, cycleDay))
      : new Date(Date.UTC(year, month - 1, cycleDay));

  const end = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, cycleDay - 1)
  );

  return {
    periodStart: start.toISOString().slice(0, 10),
    periodEnd: end.toISOString().slice(0, 10),
  };
}

/** Calendar month bounds for dashboard month tabs (`YYYY-MM`). */
export function computeCalendarMonthWindow(yearMonth: string): {
  periodStart: string;
  periodEnd: string;
} | null {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) return null;
  const [ys, ms] = yearMonth.split("-");
  const y = Number(ys);
  const m = Number(ms);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) {
    return null;
  }
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    periodStart: `${ys}-${ms}-01`,
    periodEnd: `${ys}-${ms}-${String(lastDay).padStart(2, "0")}`,
  };
}

function buildDateRangeKeys(startIso: string, endIso: string): string[] {
  const dates: string[] = [];
  const cur = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  let guard = 0;
  while (cur <= end && guard < 370) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard++;
  }
  return dates;
}

export async function getUserCategories(userId: string): Promise<CategoryDTO[]> {
  const rows = await db
    .select()
    .from(categories)
    .where(and(eq(categories.userId, userId), eq(categories.isArchived, false)))
    .orderBy(categories.kind, categories.name);

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    groupType: r.groupType,
    color: r.color,
    icon: r.icon,
  }));
}

export async function getDashboardSnapshot(
  authUser: {
    id: string;
    email?: string | null;
    user_metadata?: Record<string, unknown>;
  },
  customPeriod?: { from?: string; to?: string }
): Promise<DashboardSnapshot> {
  const profile = await ensureUserWorkspace(authUser);
  const defaultWindow = computeCurrentBillingWindow(profile.billingCycleDay);
  const periodStart = customPeriod?.from || defaultWindow.periodStart;
  const periodEnd = customPeriod?.to || defaultWindow.periodEnd;

  const [catRows, budgetRows, txRows, rollupRows] = await Promise.all([
    getUserCategories(profile.id),
    db
      .select()
      .from(budgets)
      .where(
        and(
          eq(budgets.userId, profile.id),
          lte(budgets.periodStart, periodEnd),
          gte(budgets.periodEnd, periodStart)
        )
      )
      .orderBy(desc(budgets.createdAt)),
    db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, profile.id),
          gte(transactions.occurredAt, periodStart),
          lte(transactions.occurredAt, periodEnd)
        )
      )
      .orderBy(desc(transactions.occurredAt), desc(transactions.id)),
    db
      .select()
      .from(monthlyRollups)
      .where(eq(monthlyRollups.userId, profile.id))
      .orderBy(desc(monthlyRollups.yearMonth))
      .limit(6),
  ]);

  const catMap = new Map(catRows.map((c) => [c.id, c]));

  let totalIncomeMinor = 0n;
  let totalExpenseMinor = 0n;
  let pendingExpenseMinor = 0n;

  const dailyMap = new Map<string, DailyCashflowPoint>();
  for (const dateKey of buildDateRangeKeys(periodStart, periodEnd)) {
    dailyMap.set(dateKey, {
      date: dateKey,
      incomeMinor: 0n,
      expenseMinor: 0n,
    });
  }

  const catSpendMap = new Map<string, { amount: bigint; count: number }>();
  const groupSpendMap = new Map<string, bigint>();

  for (const tx of txRows) {
    if (tx.kind === "income") {
      if (tx.status !== "pending") {
        totalIncomeMinor += tx.amountMinor;
        const pt = dailyMap.get(tx.occurredAt);
        if (pt) pt.incomeMinor += tx.amountMinor;
      }
    } else {
      if (tx.status === "pending") {
        pendingExpenseMinor += tx.amountMinor;
      } else {
        totalExpenseMinor += tx.amountMinor;
        const pt = dailyMap.get(tx.occurredAt);
        if (pt) pt.expenseMinor += tx.amountMinor;

        const cKey = tx.categoryId ?? "uncategorized";
        const curCat = catSpendMap.get(cKey) ?? { amount: 0n, count: 0 };
        curCat.amount += tx.amountMinor;
        curCat.count += 1;
        catSpendMap.set(cKey, curCat);

        groupSpendMap.set(
          tx.groupType,
          (groupSpendMap.get(tx.groupType) ?? 0n) + tx.amountMinor
        );
      }
    }
  }

  // DSA 1: Prefix-Sum Series & Sliding-Window Z-Score Anomaly Detection
  const orderedDailyPoints = Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const prefixSeries = new PrefixSumSeries(orderedDailyPoints);
  const dailyBurn7d = prefixSeries.trailingDailyBurnRate(7);
  const dailyBurn30d = prefixSeries.trailingDailyBurnRate(30);
  const rawAnomalies = detectSpendingAnomalies(orderedDailyPoints, 7, 1.85);

  let runningCumulativeMinor = 0n;
  const dailySeries = orderedDailyPoints.map((pt) => {
    runningCumulativeMinor += pt.incomeMinor - pt.expenseMinor;
    return {
      date: pt.date,
      incomeMajor: Number(pt.incomeMinor) / 100,
      expenseMajor: Number(pt.expenseMinor) / 100,
      cumulativeNetMajor: Number(runningCumulativeMinor) / 100,
    };
  });

  // Master Budget & Category Budgets evaluation
  const masterBudget = budgetRows.find((b) => b.categoryId === null);
  const masterBudgetMinor = masterBudget?.amountMinor ?? 0n;
  const taxReserveMinor = computeBasisPointsMinor(
    totalIncomeMinor,
    profile.taxRateBps
  );

  const netBalanceMinor =
    totalIncomeMinor - totalExpenseMinor - taxReserveMinor;
  const availableBudgetMinor =
    masterBudgetMinor > 0n
      ? masterBudgetMinor - totalExpenseMinor
      : netBalanceMinor;

  const budgetUtilizationPct =
    masterBudgetMinor > 0n
      ? computeUtilizationPct(totalExpenseMinor, masterBudgetMinor)
      : totalIncomeMinor > 0n
        ? computeUtilizationPct(totalExpenseMinor, totalIncomeMinor)
        : 0;

  const savingsRatePct =
    totalIncomeMinor > 0n
      ? Math.max(
          -100,
          Math.round(
            (Number(netBalanceMinor) / Number(totalIncomeMinor)) * 1000
          ) / 10
        )
      : 0;

  // DSA 2: Bounded Min-Heap Top-K Spending Categories (O(N log K))
  const allCatSpends = Array.from(catSpendMap.entries()).map(
    ([catId, stats]) => {
      const cat = catMap.get(catId);
      return {
        categoryId: catId,
        name: cat?.name ?? "Uncategorized",
        color: cat?.color ?? "#64748b",
        amountMinor: stats.amount,
        amountMinorStr: stats.amount.toString(),
        percentage:
          totalExpenseMinor > 0n
            ? computeUtilizationPct(stats.amount, totalExpenseMinor)
            : 0,
        txCount: stats.count,
      };
    }
  );

  const topCategories = selectTopK(allCatSpends, 5, (c) =>
    Number(c.amountMinor)
  ).map(({ amountMinor: _omit, ...rest }) => rest);

  const groupBreakdown = Array.from(groupSpendMap.entries())
    .map(([groupType, amt]) => ({
      groupType,
      amountMinor: amt,
      amountMinorStr: amt.toString(),
      percentage:
        totalExpenseMinor > 0n
          ? computeUtilizationPct(amt, totalExpenseMinor)
          : 0,
    }))
    .sort((a, b) => Number(b.amountMinor - a.amountMinor))
    .map(({ amountMinor: _omit, ...rest }) => rest);

  // Budget status DTOs ranked by utilization urgency via BoundedMinHeap
  const evaluatedBudgets: BudgetStatusDTO[] = budgetRows.map((b) => {
    const cat = b.categoryId ? catMap.get(b.categoryId) : null;
    const spent = b.categoryId
      ? (catSpendMap.get(b.categoryId)?.amount ?? 0n)
      : totalExpenseMinor;
    const remaining = b.amountMinor - spent;
    const pct = computeUtilizationPct(spent, b.amountMinor);

    return {
      id: b.id,
      name: b.name,
      categoryId: b.categoryId,
      categoryName: cat?.name ?? "Overall Master Budget",
      categoryColor: cat?.color ?? "#3C8775",
      limitMinorStr: b.amountMinor.toString(),
      spentMinorStr: spent.toString(),
      remainingMinorStr: remaining.toString(),
      utilizationPct: pct,
      alertThresholdPct: b.alertThresholdPct,
      periodStart: b.periodStart,
      periodEnd: b.periodEnd,
      isOverThreshold: pct >= b.alertThresholdPct,
      isExceeded: spent > b.amountMinor,
      notes: b.notes ?? null,
    };
  });

  const budgetAlerts = selectTopK(
    evaluatedBudgets,
    6,
    (b) => b.utilizationPct
  );

  const recentTransactions: TransactionDTO[] = txRows.slice(0, 10).map((tx) => {
    const cat = tx.categoryId ? catMap.get(tx.categoryId) : null;
    return {
      id: tx.id,
      title: tx.title,
      description: tx.description,
      kind: tx.kind,
      status: tx.status,
      groupType: tx.groupType,
      categoryId: tx.categoryId,
      categoryName: cat?.name ?? "Uncategorized",
      categoryColor: cat?.color ?? "#64748b",
      amountMinorStr: tx.amountMinor.toString(),
      amountMajorStr: minorToMajorString(tx.amountMinor),
      currency: tx.currency,
      occurredAt: tx.occurredAt,
      isRecurring: tx.isRecurring,
      recurringInterval: tx.recurringInterval ?? null,
    };
  });

  const monthlyHistory = [...rollupRows]
    .reverse()
    .map((r) => ({
      yearMonth: r.yearMonth,
      incomeMajor: Number(r.incomeMinor) / 100,
      expenseMajor: Number(r.expenseMinor) / 100,
      txCount: r.txCount,
    }));

  return {
    profile,
    periodStart,
    periodEnd,
    summary: {
      masterBudgetMinorStr: masterBudgetMinor.toString(),
      hasMasterBudget: Boolean(masterBudget),
      totalIncomeMinorStr: totalIncomeMinor.toString(),
      totalExpenseMinorStr: totalExpenseMinor.toString(),
      pendingExpenseMinorStr: pendingExpenseMinor.toString(),
      taxReserveMinorStr: taxReserveMinor.toString(),
      netBalanceMinorStr: netBalanceMinor.toString(),
      availableBudgetMinorStr: availableBudgetMinor.toString(),
      budgetUtilizationPct,
      savingsRatePct,
      dailyBurn7dMinorStr: dailyBurn7d.toString(),
      dailyBurn30dMinorStr: dailyBurn30d.toString(),
    },
    dailySeries,
    groupBreakdown,
    topCategories,
    budgetAlerts,
    anomalies: rawAnomalies.map((a) => ({
      date: a.date,
      expenseMinorStr: a.expenseMinor.toString(),
      rollingMeanMinorStr: a.rollingMeanMinor.toString(),
      zScore: a.zScore,
    })),
    recentTransactions,
    categories: catRows,
    monthlyHistory,
  };
}

export interface TransactionFilterInput {
  cursor?: string;
  limit?: number;
  kind?: "income" | "expense" | "all";
  status?: "done" | "ongoing" | "pending" | "all";
  groupType?: string;
  categoryId?: string;
  q?: string;
  from?: string;
  to?: string;
}

/**
 * O(log N) Composite B-Tree Keyset Paginated Transaction Explorer.
 */
export async function listTransactionsKeyset(
  userId: string,
  filters: TransactionFilterInput = {}
): Promise<{
  items: TransactionDTO[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  const pageSize = Math.max(5, Math.min(50, filters.limit ?? 20));
  const decodedCursor = filters.cursor
    ? decodeKeysetCursor(filters.cursor)
    : null;

  const conditions = [eq(transactions.userId, userId)];

  if (filters.kind && filters.kind !== "all") {
    conditions.push(eq(transactions.kind, filters.kind));
  }
  if (filters.status && filters.status !== "all") {
    conditions.push(eq(transactions.status, filters.status));
  }
  if (filters.groupType && filters.groupType !== "all") {
    conditions.push(
      eq(
        transactions.groupType,
        filters.groupType as
          | "personal"
          | "work"
          | "donation"
          | "investment"
          | "custom"
      )
    );
  }
  if (filters.categoryId && filters.categoryId !== "all") {
    conditions.push(eq(transactions.categoryId, filters.categoryId));
  }
  if (filters.from) {
    conditions.push(gte(transactions.occurredAt, filters.from));
  }
  if (filters.to) {
    conditions.push(lte(transactions.occurredAt, filters.to));
  }
  if (filters.q && filters.q.trim().length > 0) {
    const pattern = `%${filters.q.trim()}%`;
    conditions.push(
      or(
        ilike(transactions.title, pattern),
        ilike(transactions.description, pattern)
      )!
    );
  }

  if (decodedCursor) {
    conditions.push(
      or(
        lt(transactions.occurredAt, decodedCursor.occurredAt),
        and(
          eq(transactions.occurredAt, decodedCursor.occurredAt),
          sql`${transactions.id} < ${decodedCursor.id}::uuid`
        )
      )!
    );
  }

  const [rows, catRows] = await Promise.all([
    db
      .select()
      .from(transactions)
      .where(and(...conditions))
      .orderBy(desc(transactions.occurredAt), desc(transactions.id))
      .limit(pageSize + 1),
    getUserCategories(userId),
  ]);

  const catMap = new Map(catRows.map((c) => [c.id, c]));
  const hasMore = rows.length > pageSize;
  const sliced = hasMore ? rows.slice(0, pageSize) : rows;
  const lastRow = sliced.at(-1);

  const nextCursor =
    hasMore && lastRow
      ? encodeKeysetCursor({ occurredAt: lastRow.occurredAt, id: lastRow.id })
      : null;

  return {
    items: sliced.map((tx) => {
      const cat = tx.categoryId ? catMap.get(tx.categoryId) : null;
      return {
        id: tx.id,
        title: tx.title,
        description: tx.description,
        kind: tx.kind,
        status: tx.status,
        groupType: tx.groupType,
        categoryId: tx.categoryId,
        categoryName: cat?.name ?? "Uncategorized",
        categoryColor: cat?.color ?? "#64748b",
        amountMinorStr: tx.amountMinor.toString(),
        amountMajorStr: minorToMajorString(tx.amountMinor),
        currency: tx.currency,
        occurredAt: tx.occurredAt,
        isRecurring: tx.isRecurring,
        recurringInterval: tx.recurringInterval ?? null,
      };
    }),
    nextCursor,
    hasMore,
  };
}
