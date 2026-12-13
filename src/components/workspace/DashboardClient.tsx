"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  ArrowDownLeft,
  Wallet,
  PieChart,
  AlertTriangle,
  Send,
  Plus,
  TrendingUp,
  TrendingDown,
  Sparkles,
} from "lucide-react";
import type { DashboardSnapshot, TransactionDTO } from "@/lib/finance/queries";
import { formatCurrency } from "@/lib/finance/money";
import { seedSampleDatasetAction } from "@/app/actions/finance";
import { TransactionDialog } from "./TransactionDialog";

const DONUT = ["#e03d3d", "#171717", "#f0c419", "#bdbdbd", "#8a8a8a"];

function shiftYearMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y!, (m ?? 1) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthTabLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y!, (m ?? 1) - 1, 1)).toLocaleString("en", {
    month: "short",
    timeZone: "UTC",
  });
}

function dayNum(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso.slice(-2) : String(d.getDate());
}

function greetingForHour(h: number) {
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function SpendBars({
  series,
  active,
  onSelect,
  currency,
}: {
  series: Array<{ date: string; expense: number }>;
  active: string | null;
  onSelect: (date: string) => void;
  currency: string;
}) {
  if (series.length === 0) {
    return (
      <div className="h-48 grid place-items-center text-sm text-[var(--text-muted)]">
        No spending this cycle yet
      </div>
    );
  }

  const max = Math.max(1, ...series.map((s) => s.expense));
  const showEvery = Math.ceil(series.length / 10);
  const activeRow = series.find((s) => s.date === active);

  return (
    <div className="space-y-2">
      <div className="h-7 flex items-end">
        {activeRow ? (
          <p className="text-sm font-semibold tabular-nums animate-[soft-enter_280ms_var(--ease-out)]">
            {formatCurrency(BigInt(Math.round(activeRow.expense * 100)), currency)}
            <span className="text-[var(--text-muted)] font-medium ml-2 text-xs">
              {activeRow.date}
            </span>
          </p>
        ) : (
          <p className="text-xs text-[var(--text-soft)]">Tap a bar to inspect a day</p>
        )}
      </div>
      <div
        className="h-44 flex items-end gap-[3px] sm:gap-1.5"
        role="img"
        aria-label="Daily spending"
      >
        {series.map((row, i) => {
          const h = Math.max(6, (row.expense / max) * 100);
          const selected = row.date === active;
          return (
            <button
              key={row.date}
              type="button"
              onClick={() => onSelect(row.date)}
              className="group relative flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1.5"
              aria-pressed={selected}
              aria-label={`${row.date}: ${row.expense}`}
            >
              <span
                className={`w-full max-w-[14px] rounded-full transition-[height,background-color,transform] duration-300 ease-out ${
                  selected
                    ? "bg-[var(--accent-red)] scale-x-110"
                    : "bg-[var(--bg-muted)] group-hover:bg-[#d4cfc4]"
                }`}
                style={{ height: `${h}%` }}
              />
              {i % showEvery === 0 || i === series.length - 1 ? (
                <span className="text-[10px] text-[var(--text-soft)] leading-none">
                  {dayNum(row.date)}
                </span>
              ) : (
                <span className="h-2.5" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Donut({
  items,
}: {
  items: DashboardSnapshot["topCategories"];
}) {
  const size = 132;
  const stroke = 16;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const slices = items.slice(0, 5);

  if (slices.length === 0) {
    return (
      <div
        className="rounded-full border-[16px] border-[var(--bg-muted)]"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="-rotate-90"
      aria-hidden="true"
    >
      {slices.map((cat, i) => {
        const pct = Math.max(0, Math.min(100, cat.percentage)) / 100;
        const dash = pct * c;
        const gap = c - dash;
        const cur = offset;
        offset += dash;
        return (
          <circle
            key={cat.categoryId}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={cat.color || DONUT[i % DONUT.length]}
            strokeWidth={stroke}
            strokeDasharray={`${dash} ${gap}`}
            strokeDashoffset={-cur}
            className="transition-[stroke-dasharray] duration-500"
          />
        );
      })}
    </svg>
  );
}

export function DashboardClient({
  snapshot,
  activeMonth,
}: {
  snapshot: DashboardSnapshot;
  activeMonth: string;
}) {
  const { profile, summary } = snapshot;
  const cur = profile.preferredCurrency;
  const router = useRouter();
  const [isSeeding, startSeed] = useTransition();
  const [isMonthNav, startMonthNav] = useTransition();
  const [seedMsg, setSeedMsg] = useState<string | null>(null);
  const [editingTx, setEditingTx] = useState<TransactionDTO | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [activeBar, setActiveBar] = useState<string | null>(null);

  const firstName = profile.displayName.split(/\s+/)[0] || "there";
  const greeting = greetingForHour(new Date().getHours());

  const monthTabs = useMemo(() => {
    const fromHistory = snapshot.monthlyHistory.map((h) => h.yearMonth);
    const anchor = /^\d{4}-\d{2}$/.test(activeMonth)
      ? activeMonth
      : snapshot.periodStart.slice(0, 7);
    const trailing = [3, 2, 1, 0].map((i) => shiftYearMonth(anchor, -i));
    const merged = [...new Set([...fromHistory, ...trailing])].sort();
    // Keep a compact strip around the active month (up to 4)
    const idx = merged.indexOf(anchor);
    if (idx < 0) return trailing;
    const start = Math.max(0, Math.min(idx - 2, merged.length - 4));
    return merged.slice(start, start + 4);
  }, [activeMonth, snapshot.monthlyHistory, snapshot.periodStart]);

  const selectMonth = (ym: string) => {
    if (ym === activeMonth) return;
    setActiveBar(null);
    startMonthNav(() => {
      router.push(`/dashboard?month=${ym}`);
    });
  };

  const barData = useMemo(
    () =>
      snapshot.dailySeries.map((d) => ({
        date: d.date,
        expense: Math.max(0, Math.round(d.expenseMajor)),
      })),
    [snapshot.dailySeries]
  );

  const peakDate = useMemo(() => {
    if (!barData.length) return null;
    return barData.reduce((a, b) => (b.expense > a.expense ? b : a)).date;
  }, [barData]);

  const highlighted = activeBar ?? peakDate;

  const savingsTarget = BigInt(
    summary.hasMasterBudget
      ? summary.masterBudgetMinorStr
      : summary.totalIncomeMinorStr || "0"
  );
  const savingsCurrent = BigInt(summary.netBalanceMinorStr);
  const savingsPct = Math.max(
    0,
    Math.min(
      100,
      savingsTarget > 0n
        ? Number((savingsCurrent * 100n) / savingsTarget)
        : Math.max(0, summary.savingsRatePct)
    )
  );

  const todayTx = snapshot.recentTransactions.slice(0, 5);
  const quickPeople = snapshot.recentTransactions
    .filter((t) => t.kind === "expense")
    .slice(0, 5);
  const hotBudgets = snapshot.budgetAlerts.slice(0, 3);

  const isEmpty =
    snapshot.recentTransactions.length === 0 && !summary.hasMasterBudget;

  const openNew = () => {
    setEditingTx(null);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-5 cfm-enter">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[var(--text-muted)]">
            {greeting}, {firstName}
          </p>
          <h1
            id="main-content"
            tabIndex={-1}
            className="text-[1.7rem] sm:text-[1.9rem] font-extrabold tracking-tight mt-0.5"
          >
            Your money today
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/advisor" className="cfm-btn-secondary text-sm !min-h-[40px]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Ask AI
          </Link>
          <button type="button" onClick={openNew} className="cfm-btn-primary text-sm !min-h-[40px]">
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add
          </button>
        </div>
      </header>

      {isEmpty && (
        <div className="cfm-card px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-[0.95rem]">Start with a clean slate</p>
            <p className="text-sm text-[var(--text-muted)] mt-0.5">
              Add a transfer, or load sample data to explore the board.
            </p>
            {seedMsg && (
              <p
                role="status"
                className="text-xs font-medium text-[var(--accent-red)] mt-1"
              >
                {seedMsg}
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={isSeeding}
            onClick={() =>
              startSeed(async () => {
                const res = await seedSampleDatasetAction();
                setSeedMsg(res.message || res.error || null);
              })
            }
            className="cfm-btn-primary text-sm shrink-0"
          >
            {isSeeding ? "Loading…" : "Load sample data"}
          </button>
        </div>
      )}

      {snapshot.anomalies[0] && (
        <div
          role="status"
          className="px-4 py-3 rounded-2xl bg-[#fff6e8] text-[#8a5a10] flex items-start gap-2.5 text-sm"
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <p>
            Unusual spend on <strong>{snapshot.anomalies[0].date}</strong>
            {" — "}
            {formatCurrency(BigInt(snapshot.anomalies[0].expenseMinorStr), cur)}.
          </p>
        </div>
      )}

      {/* Cashflow strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="cfm-stat cfm-stat-delay-1">
          <span className="cfm-stat-label">
            <TrendingUp className="w-3.5 h-3.5 text-[var(--positive)]" aria-hidden="true" />
            Income
          </span>
          <span className="cfm-stat-value text-[var(--positive)]">
            {formatCurrency(BigInt(summary.totalIncomeMinorStr), cur)}
          </span>
        </div>
        <div className="cfm-stat cfm-stat-delay-2">
          <span className="cfm-stat-label">
            <TrendingDown className="w-3.5 h-3.5 text-[var(--negative)]" aria-hidden="true" />
            Spent
          </span>
          <span className="cfm-stat-value text-[var(--negative)]">
            {formatCurrency(BigInt(summary.totalExpenseMinorStr), cur)}
          </span>
        </div>
        <div className="cfm-stat cfm-stat-delay-3">
          <span className="cfm-stat-label">
            <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
            Net
          </span>
          <span className="cfm-stat-value">
            {formatCurrency(BigInt(summary.netBalanceMinorStr), cur)}
          </span>
        </div>
        <div className="cfm-stat cfm-stat-delay-4">
          <span className="cfm-stat-label">
            <PieChart className="w-3.5 h-3.5" aria-hidden="true" />
            Saved
          </span>
          <span className="cfm-stat-value">{Math.round(summary.savingsRatePct)}%</span>
        </div>
      </div>

      {/* Top bento */}
      <div className="grid gap-4 xl:grid-cols-[minmax(260px,0.9fr)_1.55fr]">
        <article className="cfm-card-hero p-6 flex flex-col justify-between min-h-[280px] relative overflow-hidden">
          <div
            className="pointer-events-none absolute -right-8 -top-10 w-40 h-40 rounded-full bg-white/10 blur-2xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -left-6 bottom-8 w-28 h-28 rounded-full bg-black/10 blur-xl"
            aria-hidden="true"
          />
          <div className="relative">
            <p className="text-white/70 text-sm font-medium">Available balance</p>
            <p className="mt-3 text-[2.35rem] sm:text-[2.75rem] font-extrabold tracking-tight leading-none">
              {formatCurrency(BigInt(summary.netBalanceMinorStr), cur)}
            </p>
            <p className="mt-3 text-xs text-white/55">
              {snapshot.periodStart} → {snapshot.periodEnd}
            </p>
          </div>

          <div className="relative grid grid-cols-2 gap-2 mt-8">
            <button type="button" onClick={openNew} className="cfm-btn-ghost">
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              Send
            </button>
            <Link href="/transactions" className="cfm-btn-ghost">
              <ArrowDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
              History
            </Link>
            <Link href="/budgets" className="cfm-btn-ghost">
              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
              Budgets
            </Link>
            <Link href="/reports" className="cfm-btn-ghost">
              <PieChart className="w-3.5 h-3.5" aria-hidden="true" />
              Reports
            </Link>
          </div>
        </article>

        <article className="cfm-card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-soft)]">
                Spending
              </p>
              <p className="mt-1 text-[1.85rem] sm:text-[2.15rem] font-extrabold tracking-tight leading-none">
                {formatCurrency(BigInt(summary.totalExpenseMinorStr), cur)}
              </p>
              <div
                className={`mt-3 flex items-center gap-0.5 ${
                  isMonthNav ? "opacity-60" : ""
                }`}
                role="tablist"
                aria-label="Month"
              >
                {monthTabs.map((ym) => (
                  <button
                    key={ym}
                    type="button"
                    role="tab"
                    aria-selected={ym === activeMonth}
                    disabled={isMonthNav}
                    onClick={() => selectMonth(ym)}
                    className="cfm-month-tab"
                  >
                    {monthTabLabel(ym)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <SpendBars
            series={barData}
            active={highlighted}
            onSelect={setActiveBar}
            currency={cur}
          />
        </article>
      </div>

      {/* Budget pulse */}
      {hotBudgets.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[0.95rem]">Budget pulse</h2>
            <Link
              href="/budgets"
              className="text-xs font-semibold text-[var(--accent-red)]"
            >
              Manage
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {hotBudgets.map((b) => (
              <article key={b.id} className="cfm-card p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">{b.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">
                      {b.categoryName}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-extrabold tabular-nums ${
                      b.isExceeded
                        ? "text-[var(--negative)]"
                        : b.isOverThreshold
                          ? "text-amber-700"
                          : "text-[var(--text-main)]"
                    }`}
                  >
                    {b.utilizationPct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-muted)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-[width] duration-500 ${
                      b.isExceeded
                        ? "bg-rose-500"
                        : b.isOverThreshold
                          ? "bg-amber-500"
                          : "bg-[var(--accent-red)]"
                    }`}
                    style={{ width: `${Math.min(100, b.utilizationPct)}%` }}
                  />
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  {formatCurrency(BigInt(b.spentMinorStr), cur)} of{" "}
                  {formatCurrency(BigInt(b.limitMinorStr), cur)}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Middle row */}
      <div className="grid gap-4 lg:grid-cols-12">
        <article className="lg:col-span-3 cfm-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-[0.95rem]">Savings goal</h2>
            <Link
              href="/budgets"
              className="text-xs font-semibold text-[var(--accent-red)]"
            >
              Edit
            </Link>
          </div>

          <div className="relative w-[7.75rem] h-[7.75rem] mx-auto">
            <svg
              viewBox="0 0 120 120"
              className="w-full h-full -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="60"
                cy="60"
                r="46"
                fill="none"
                stroke="var(--bg-muted)"
                strokeWidth="11"
              />
              <circle
                cx="60"
                cy="60"
                r="46"
                fill="none"
                stroke="var(--accent-red)"
                strokeWidth="11"
                strokeLinecap="round"
                strokeDasharray={`${(savingsPct / 100) * 2 * Math.PI * 46} ${2 * Math.PI * 46}`}
                className="transition-[stroke-dasharray] duration-700"
              />
            </svg>
            <div className="absolute inset-0 grid place-items-center">
              <span className="text-xl font-extrabold tracking-tight">
                {Math.round(savingsPct)}%
              </span>
            </div>
          </div>

          <dl className="mt-5 space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--text-muted)]">Target</dt>
              <dd className="font-semibold">{formatCurrency(savingsTarget, cur)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--text-muted)]">Saved</dt>
              <dd className="font-semibold">
                {formatCurrency(savingsCurrent, cur)}
              </dd>
            </div>
          </dl>
        </article>

        <article className="lg:col-span-4 cfm-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-[0.95rem]">Categories</h2>
            <Link
              href="/reports"
              className="text-xs font-semibold text-[var(--accent-red)]"
            >
              See all
            </Link>
          </div>

          <div className="flex items-center gap-4">
            <Donut items={snapshot.topCategories} />
            <ul className="flex-1 space-y-2.5 min-w-0" role="list">
              {snapshot.topCategories.length === 0 ? (
                <li className="text-sm text-[var(--text-muted)]">No categories yet</li>
              ) : (
                snapshot.topCategories.slice(0, 4).map((cat, i) => (
                  <li
                    key={cat.categoryId}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: cat.color || DONUT[i % DONUT.length],
                        }}
                      />
                      <span className="truncate">{cat.name}</span>
                    </span>
                    <span className="font-bold tabular-nums shrink-0">
                      {cat.percentage}%
                    </span>
                  </li>
                ))
              )}
            </ul>
          </div>
        </article>

        <article className="lg:col-span-5 cfm-card p-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-bold text-[0.95rem]">Recent</h2>
            <Link
              href="/transactions"
              className="text-xs font-semibold text-[var(--accent-red)]"
            >
              All
            </Link>
          </div>

          {todayTx.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--text-muted)]">
              Nothing recorded yet
            </p>
          ) : (
            <ul role="list">
              {todayTx.map((tx) => (
                <li key={tx.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTx(tx);
                      setDialogOpen(true);
                    }}
                    className="cfm-tx-row"
                  >
                    <span
                      className="w-10 h-10 rounded-full grid place-items-center shrink-0 text-white"
                      style={{ backgroundColor: tx.categoryColor || "#171717" }}
                    >
                      {tx.kind === "income" ? (
                        <ArrowDownLeft className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold text-sm truncate">
                        {tx.title}
                      </span>
                      <span className="block text-xs text-[var(--text-muted)] truncate">
                        {tx.categoryName}
                      </span>
                    </span>
                    <span
                      className={`font-bold text-sm tabular-nums shrink-0 ${
                        tx.kind === "income"
                          ? "text-[var(--positive)]"
                          : "text-[var(--negative)]"
                      }`}
                    >
                      {tx.kind === "income" ? "+" : "−"}
                      {formatCurrency(BigInt(tx.amountMinorStr), tx.currency)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>

      {/* Send again */}
      <article className="cfm-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-[0.95rem]">Send again</h2>
          <button
            type="button"
            onClick={openNew}
            className="text-xs font-semibold text-[var(--accent-red)]"
          >
            New transfer
          </button>
        </div>

        <div className="flex items-center gap-4 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={openNew}
            className="w-14 h-14 rounded-full border border-dashed border-[rgba(20,20,20,0.18)] grid place-items-center text-[var(--text-muted)] hover:border-[var(--accent-red)] hover:text-[var(--accent-red)] transition-colors shrink-0"
            aria-label="New transfer"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
          </button>

          {quickPeople.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              Recent payees show up here
            </p>
          ) : (
            quickPeople.map((tx) => (
              <button
                key={tx.id}
                type="button"
                onClick={() => {
                  setEditingTx(tx);
                  setDialogOpen(true);
                }}
                className="flex flex-col items-center gap-1.5 w-[4.25rem] shrink-0"
                title={tx.title}
              >
                <span
                  className="w-14 h-14 rounded-full grid place-items-center text-white text-sm font-bold ring-2 ring-white shadow-sm"
                  style={{ backgroundColor: tx.categoryColor || "#171717" }}
                >
                  {tx.title.slice(0, 2).toUpperCase()}
                </span>
                <span className="text-[11px] text-[var(--text-muted)] truncate w-full text-center">
                  {tx.title.split(/\s+/)[0]}
                </span>
              </button>
            ))
          )}
        </div>
      </article>

      <TransactionDialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditingTx(null);
        }}
        categories={snapshot.categories}
        currency={cur}
        initialTx={editingTx}
      />
    </div>
  );
}
