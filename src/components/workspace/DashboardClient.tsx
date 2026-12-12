"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  AlertTriangle,
  Sparkles,
  Plus,
  ArrowRight,
  Flame,
  Database,
} from "lucide-react";
import type { DashboardSnapshot, TransactionDTO } from "@/lib/finance/queries";
import { formatCurrency } from "@/lib/finance/money";
import { seedSampleDatasetAction } from "@/app/actions/finance";
import { TransactionDialog } from "./TransactionDialog";

function ProgressRing({
  percentage,
  color,
  label,
}: {
  percentage: number;
  color: string;
  label: string;
}) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative w-20 h-20 shrink-0 grid place-items-center">
      <svg
        role="img"
        aria-label={`${label}: ${Math.round(percentage)}%`}
        viewBox="0 0 84 84"
        className="w-20 h-20 -rotate-90"
      >
        <title>{`${label}: ${Math.round(percentage)}%`}</title>
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          stroke="var(--bg-muted)"
          strokeWidth="8"
        />
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
        />
      </svg>
      <span className="absolute text-xs font-extrabold">
        {Math.round(percentage)}%
      </span>
    </div>
  );
}

function CashflowTrendSvg({
  series,
  currency,
}: {
  series: DashboardSnapshot["dailySeries"];
  currency: string;
}) {
  if (series.length === 0) {
    return (
      <p className="text-sm text-[var(--text-muted)] py-10 text-center">
        No daily cash-flow points in this period yet.
      </p>
    );
  }

  const width = 640;
  const height = 210;
  const padX = 24;
  const padY = 20;

  const maxVal = Math.max(
    1,
    ...series.map((d) => Math.max(d.incomeMajor, d.expenseMajor))
  );

  const toX = (idx: number) =>
    series.length === 1
      ? width / 2
      : padX + (idx / (series.length - 1)) * (width - padX * 2);

  const toY = (val: number) =>
    height - padY - (val / maxVal) * (height - padY * 2);

  const expensePoints = series
    .map((d, i) => `${toX(i).toFixed(1)},${toY(d.expenseMajor).toFixed(1)}`)
    .join(" ");

  const incomePoints = series
    .map((d, i) => `${toX(i).toFixed(1)},${toY(d.incomeMajor).toFixed(1)}`)
    .join(" ");

  const areaPath =
    series.length > 1
      ? `M ${toX(0).toFixed(1)},${height - padY} L ${series
          .map(
            (d, i) => `${toX(i).toFixed(1)},${toY(d.expenseMajor).toFixed(1)}`
          )
          .join(" L ")} L ${toX(series.length - 1).toFixed(1)},${height - padY} Z`
      : "";

  return (
    <figure className="space-y-2">
      <svg
        role="img"
        aria-label={`Daily income and expense trend in ${currency}`}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-52 overflow-visible"
      >
        <title>Daily Cashflow Velocity Chart</title>
        <defs>
          <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ef4444" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#ef4444" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((ratio) => {
          const y = height - padY - ratio * (height - padY * 2);
          return (
            <line
              key={ratio}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="var(--border-subtle)"
              strokeDasharray="4 4"
              strokeWidth="1"
            />
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#expGrad)" />}

        <polyline
          fill="none"
          stroke="#10b981"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={incomePoints}
        />
        <polyline
          fill="none"
          stroke="#ef4444"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={expensePoints}
        />
      </svg>
      <figcaption className="flex items-center justify-between text-xs text-[var(--text-muted)]">
        <span>{series[0]?.date}</span>
        <span className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            Expenses
          </span>
        </span>
        <span>{series.at(-1)?.date}</span>
      </figcaption>
    </figure>
  );
}

export function DashboardClient({ snapshot }: { snapshot: DashboardSnapshot }) {
  const { profile, summary } = snapshot;
  const cur = profile.preferredCurrency;
  const [isSeeding, startSeed] = useTransition();
  const [seedMsg, setSeedMsg] = useState<string | null>(null);
  const [editingTx, setEditingTx] = useState<TransactionDTO | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const isEmptyWorkspace =
    snapshot.recentTransactions.length === 0 &&
    !summary.hasMasterBudget;

  const handleSeed = () => {
    startSeed(async () => {
      const res = await seedSampleDatasetAction();
      setSeedMsg(res.message || res.error || null);
    });
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            id="main-content"
            tabIndex={-1}
            className="text-2xl sm:text-3xl font-extrabold tracking-tight"
          >
            Financial Dashboard
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Active Cycle: <strong>{snapshot.periodStart}</strong> to{" "}
            <strong>{snapshot.periodEnd}</strong> · Currency:{" "}
            <strong>{cur}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/advisor" className="cfm-btn-secondary text-sm">
            <Sparkles className="w-4 h-4 text-[var(--brand)]" aria-hidden="true" />
            Ask AI Advisor
          </Link>
          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setDialogOpen(true);
            }}
            className="cfm-btn-primary text-sm"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Record Transaction
          </button>
        </div>
      </div>

      {/* Empty Workspace Quick Starter Banner */}
      {isEmptyWorkspace && (
        <div className="cfm-card p-5 border-emerald-500/40 bg-emerald-500/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-bold text-base flex items-center gap-2">
              <Database className="w-4 h-4 text-[var(--brand)]" aria-hidden="true" />
              Your isolated PostgreSQL ledger is ready!
            </p>
            <p className="text-sm text-[var(--text-muted)]">
              Add your first budget or transaction, or load a sample dataset to
              explore Prefix-Sum charts, PDF statements, and Gemini 3.5 Flash
              Small RAG right away.
            </p>
            {seedMsg && (
              <p role="status" className="text-xs font-semibold text-[var(--brand)]">
                {seedMsg}
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={isSeeding}
            onClick={handleSeed}
            className="cfm-btn-primary text-sm shrink-0"
          >
            {isSeeding ? "Loading sample data..." : "Load Sample Dataset"}
          </button>
        </div>
      )}

      {/* Z-Score Spending Anomaly Alert */}
      {snapshot.anomalies.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="p-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 flex items-start gap-3"
        >
          <AlertTriangle
            className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="text-sm space-y-0.5">
            <p className="font-bold text-amber-800 dark:text-amber-200">
              Sliding-Window Z-Score Spending Spike Detected
            </p>
            <p className="text-amber-900/80 dark:text-amber-200/80">
              On <strong>{snapshot.anomalies[0]!.date}</strong>, spending reached{" "}
              <strong>
                {formatCurrency(
                  BigInt(snapshot.anomalies[0]!.expenseMinorStr),
                  cur
                )}
              </strong>{" "}
              (Z-score {snapshot.anomalies[0]!.zScore} vs trailing 7-day average{" "}
              {formatCurrency(
                BigInt(snapshot.anomalies[0]!.rollingMeanMinorStr),
                cur
              )}
              ).
            </p>
          </div>
        </div>
      )}

      {/* 3 Signature CashFlowMate KPI Cards with SVG Progress Rings */}
      <section aria-label="Key financial metrics" className="grid md:grid-cols-3 gap-5">
        <article className="cfm-card p-5 flex items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Wallet className="w-4 h-4 text-[var(--brand)]" aria-hidden="true" />
              {summary.hasMasterBudget ? "Master Budget" : "Verified Income"}
            </span>
            <p className="text-2xl font-extrabold truncate">
              {formatCurrency(
                BigInt(
                  summary.hasMasterBudget
                    ? summary.masterBudgetMinorStr
                    : summary.totalIncomeMinorStr
                ),
                cur
              )}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Income:{" "}
              {formatCurrency(BigInt(summary.totalIncomeMinorStr), cur)}
            </p>
          </div>
          <ProgressRing
            percentage={summary.budgetUtilizationPct}
            color="#2b7563"
            label="Budget utilization"
          />
        </article>

        <article className="cfm-card p-5 flex items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <TrendingDown className="w-4 h-4 text-rose-500" aria-hidden="true" />
              Total Expenses
            </span>
            <p className="text-2xl font-extrabold truncate">
              {formatCurrency(BigInt(summary.totalExpenseMinorStr), cur)}
            </p>
            <p className="text-xs text-[var(--text-muted)] flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
              7d burn:{" "}
              {formatCurrency(BigInt(summary.dailyBurn7dMinorStr), cur)}/day
            </p>
          </div>
          <ProgressRing
            percentage={summary.budgetUtilizationPct}
            color={summary.budgetUtilizationPct >= 85 ? "#ef4444" : "#f59e0b"}
            label="Expense ratio"
          />
        </article>

        <article className="cfm-card p-5 flex items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <TrendingUp className="w-4 h-4 text-emerald-500" aria-hidden="true" />
              Net Balance
            </span>
            <p className="text-2xl font-extrabold truncate">
              {formatCurrency(BigInt(summary.netBalanceMinorStr), cur)}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Pending:{" "}
              {formatCurrency(BigInt(summary.pendingExpenseMinorStr), cur)}
            </p>
          </div>
          <ProgressRing
            percentage={Math.max(0, summary.savingsRatePct)}
            color="#10b981"
            label="Net savings rate"
          />
        </article>
      </section>

      {/* Middle Analytics Grid: Daily Cashflow Chart + Top-K Categories & Groups */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 cfm-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Cash-Flow Velocity</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Prefix-Sum daily income vs settled expenditure
              </p>
            </div>
            <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-[var(--bg-muted)]">
              30d avg:{" "}
              {formatCurrency(BigInt(summary.dailyBurn30dMinorStr), cur)}/day
            </span>
          </div>
          <CashflowTrendSvg series={snapshot.dailySeries} currency={cur} />
        </section>

        <section className="lg:col-span-5 cfm-card p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Top Spending Categories</h2>
            <Link
              href="/budgets"
              className="text-xs font-semibold text-[var(--brand)] hover:underline"
            >
              Manage Budgets
            </Link>
          </div>

          {snapshot.topCategories.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-6">
              Record expenses to inspect Top-K category rankings.
            </p>
          ) : (
            <ul className="space-y-3.5" role="list">
              {snapshot.topCategories.map((cat) => (
                <li key={cat.categoryId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      {cat.name}
                    </span>
                    <span className="font-semibold">
                      {formatCurrency(BigInt(cat.amountMinorStr), cur)}{" "}
                      <span className="text-xs text-[var(--text-muted)]">
                        ({cat.percentage}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, cat.percentage)}%`,
                        backgroundColor: cat.color,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {snapshot.groupBreakdown.length > 0 && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Allocation Groups (Work / Personal / Donations)
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {snapshot.groupBreakdown.slice(0, 3).map((g) => (
                  <div
                    key={g.groupType}
                    className="p-2.5 rounded-xl bg-[var(--bg-muted)] text-xs"
                  >
                    <p className="capitalize text-[var(--text-muted)]">
                      {g.groupType}
                    </p>
                    <p className="font-bold mt-0.5 truncate">
                      {formatCurrency(BigInt(g.amountMinorStr), cur, {
                        compact: true,
                      })}
                    </p>
                    <p className="text-[11px] text-[var(--brand)]">
                      {g.percentage}%
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Active Budget Utilization Alerts */}
      {snapshot.budgetAlerts.length > 0 && (
        <section className="cfm-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Budget Health &amp; Thresholds</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Ranked by utilization urgency via Bounded Min-Heap
              </p>
            </div>
            <Link
              href="/budgets"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand)] hover:underline"
            >
              Configure Caps <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {snapshot.budgetAlerts.map((b) => (
              <div
                key={b.id}
                className={`p-4 rounded-xl border space-y-2.5 ${
                  b.isExceeded
                    ? "border-rose-500/50 bg-rose-500/8"
                    : b.isOverThreshold
                      ? "border-amber-500/50 bg-amber-500/8"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm">{b.name}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {b.categoryName}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                      b.isExceeded
                        ? "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                        : b.isOverThreshold
                          ? "bg-amber-500/20 text-amber-800 dark:text-amber-300"
                          : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    }`}
                  >
                    {b.utilizationPct}%
                  </span>
                </div>

                <div className="h-2 rounded-full bg-[var(--bg-muted)] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      b.isExceeded
                        ? "bg-rose-500"
                        : b.isOverThreshold
                          ? "bg-amber-500"
                          : "bg-[#2b7563]"
                    }`}
                    style={{ width: `${Math.min(100, b.utilizationPct)}%` }}
                  />
                </div>

                <div className="flex justify-between text-xs text-[var(--text-muted)]">
                  <span>
                    Spent: {formatCurrency(BigInt(b.spentMinorStr), cur)}
                  </span>
                  <span>
                    Cap: {formatCurrency(BigInt(b.limitMinorStr), cur)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Transactions Responsive @container Table */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="recent-tx-caption" className="text-lg font-bold">
            Recent Transactions
          </h2>
          <Link
            href="/transactions"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand)] hover:underline"
          >
            View All Ledger <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="recent-tx-caption"
          className="table-wrapper"
        >
          <table className="cfm-table">
            <caption className="visually-hidden">
              Recent transactions in the current billing period
            </caption>
            <thead>
              <tr>
                <th scope="col">Title</th>
                <th scope="col">Category</th>
                <th scope="col">Group</th>
                <th scope="col">Date</th>
                <th scope="col">Status</th>
                <th scope="col" className="text-right">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {snapshot.recentTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="text-center py-8 text-[var(--text-muted)]"
                  >
                    No transactions recorded for this period yet.
                  </td>
                </tr>
              ) : (
                snapshot.recentTransactions.map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() => {
                      setEditingTx(tx);
                      setDialogOpen(true);
                    }}
                    className="hover:bg-[var(--bg-muted)]/60 cursor-pointer transition"
                  >
                    <th scope="row" className="font-semibold">
                      {tx.title}
                    </th>
                    <td data-label="Category">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: tx.categoryColor }}
                        />
                        {tx.categoryName}
                      </span>
                    </td>
                    <td data-label="Group" className="capitalize text-xs">
                      {tx.groupType}
                    </td>
                    <td data-label="Date" className="font-mono text-xs">
                      {tx.occurredAt}
                    </td>
                    <td data-label="Status">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                          tx.status === "done"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : tx.status === "ongoing"
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                    <td
                      data-label="Amount"
                      className={`text-right font-mono font-bold ${
                        tx.kind === "income"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-[var(--text-main)]"
                      }`}
                    >
                      {tx.kind === "income" ? "+" : "-"}
                      {formatCurrency(BigInt(tx.amountMinorStr), tx.currency)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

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
