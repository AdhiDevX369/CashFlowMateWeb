"use client";

import { Printer, Download, Calendar } from "lucide-react";
import type { DashboardSnapshot } from "@/lib/finance/queries";
import { formatCurrency } from "@/lib/finance/money";

export function ReportClient({ snapshot }: { snapshot: DashboardSnapshot }) {
  const { profile, summary } = snapshot;
  const cur = profile.preferredCurrency;
  const taxPct = (profile.taxRateBps / 100).toFixed(2);
  const reportId = `CFM-${snapshot.periodStart.replace(/-/g, "")}`;

  const handlePrintPdf = () => {
    window.print();
  };

  const handleDownloadJson = () => {
    const payload = {
      reportId,
      generatedAt: new Date().toISOString(),
      accountHolder: profile.displayName,
      periodStart: snapshot.periodStart,
      periodEnd: snapshot.periodEnd,
      currency: cur,
      summary,
      groupBreakdown: snapshot.groupBreakdown,
      topCategories: snapshot.topCategories,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${reportId}-statement.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            id="main-content"
            tabIndex={-1}
            className="text-2xl sm:text-3xl font-extrabold tracking-tight"
          >
            Dynamic Financial Statement
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Live invoice-grade statement with dynamic tax reserves &amp; vector
            PDF print export
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="cfm-btn-secondary text-sm"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Export JSON Audit
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="cfm-btn-primary text-sm"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            Print / Save Vector PDF
          </button>
        </div>
      </div>

      {/* Dynamic Date Range Filter */}
      <search className="no-print cfm-card p-4">
        <form
          action="/reports"
          method="GET"
          className="flex flex-wrap items-end gap-3"
        >
          <div className="space-y-1">
            <label htmlFor="rep-from" className="block text-xs font-semibold">
              Statement Start Date
            </label>
            <input
              id="rep-from"
              name="from"
              type="date"
              defaultValue={snapshot.periodStart}
              className="cfm-input !min-h-[40px] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="rep-to" className="block text-xs font-semibold">
              Statement End Date
            </label>
            <input
              id="rep-to"
              name="to"
              type="date"
              defaultValue={snapshot.periodEnd}
              className="cfm-input !min-h-[40px] text-sm"
            />
          </div>
          <button
            type="submit"
            className="cfm-btn-secondary !min-h-[40px] text-sm"
          >
            <Calendar className="w-4 h-4" aria-hidden="true" />
            Generate Statement
          </button>
        </form>
      </search>

      {/* Printable Statement Sheet */}
      <article className="cfm-card print-sheet p-6 sm:p-10 space-y-8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 border-b border-[var(--border-subtle)] pb-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-extrabold text-xl">
              <span className="w-8 h-8 rounded-full bg-[var(--accent-red)] text-white grid place-items-center text-sm">
                CF
              </span>
              <span>CASHFLOWMATE STATEMENT</span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Verified Deterministic Financial Ledger Report
            </p>
          </div>

          <div className="sm:text-right space-y-1 text-sm">
            <p className="font-mono font-bold text-base text-[var(--brand)]">
              Statement #{reportId}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Period: <strong>{snapshot.periodStart}</strong> to{" "}
              <strong>{snapshot.periodEnd}</strong>
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Prepared for: <strong>{profile.displayName}</strong>
              {profile.email ? ` (${profile.email})` : ""}
            </p>
          </div>
        </div>

        {/* Executive KPI Grid */}
        <div className="grid sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-[var(--bg-muted)]">
            <p className="text-xs text-[var(--text-muted)]">Verified Income</p>
            <p className="text-lg font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
              {formatCurrency(BigInt(summary.totalIncomeMinorStr), cur)}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[var(--bg-muted)]">
            <p className="text-xs text-[var(--text-muted)]">Settled Expenses</p>
            <p className="text-lg font-extrabold font-mono">
              -{formatCurrency(BigInt(summary.totalExpenseMinorStr), cur)}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[var(--bg-muted)]">
            <p className="text-xs text-[var(--text-muted)]">
              Tax Reserve ({taxPct}%)
            </p>
            <p className="text-lg font-extrabold font-mono">
              -{formatCurrency(BigInt(summary.taxReserveMinorStr), cur)}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[var(--bg-muted)]">
            <p className="text-xs text-[var(--text-muted)]">
              Net Available Balance
            </p>
            <p className="text-lg font-extrabold font-mono text-[var(--brand)]">
              {formatCurrency(BigInt(summary.netBalanceMinorStr), cur)}
            </p>
          </div>
        </div>

        {/* Allocation Group Breakdown Table */}
        <div className="space-y-3">
          <h2 className="text-base font-bold">
            Expenditure by Allocation Group
          </h2>
          <div className="table-wrapper">
            <table className="cfm-table">
              <caption className="visually-hidden">
                Statement breakdown by allocation group
              </caption>
              <thead>
                <tr>
                  <th scope="col">Allocation Group</th>
                  <th scope="col">Share of Spend</th>
                  <th scope="col" className="text-right">
                    Total Cost
                  </th>
                </tr>
              </thead>
              <tbody>
                {snapshot.groupBreakdown.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="text-center py-6 text-[var(--text-muted)]"
                    >
                      No settled expenses in this statement window.
                    </td>
                  </tr>
                ) : (
                  snapshot.groupBreakdown.map((g) => (
                    <tr key={g.groupType}>
                      <th scope="row" className="capitalize font-semibold">
                        {g.groupType} Expenses
                      </th>
                      <td data-label="Share">{g.percentage}%</td>
                      <td
                        data-label="Total Cost"
                        className="text-right font-mono font-semibold"
                      >
                        -{formatCurrency(BigInt(g.amountMinorStr), cur)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Category Breakdown & Reconciliation Footer */}
        <div className="grid md:grid-cols-2 gap-8 pt-2">
          <div className="space-y-2.5">
            <h2 className="text-base font-bold">Top Categories</h2>
            {snapshot.topCategories.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No category expenses recorded.
              </p>
            ) : (
              <ul className="space-y-2 text-sm" role="list">
                {snapshot.topCategories.map((c) => (
                  <li
                    key={c.categoryId}
                    className="flex items-center justify-between py-1.5 border-b border-[var(--border-subtle)]"
                  >
                    <span>
                      {c.name}{" "}
                      <span className="text-xs text-[var(--text-muted)]">
                        ({c.txCount} tx)
                      </span>
                    </span>
                    <span className="font-mono font-semibold">
                      {formatCurrency(BigInt(c.amountMinorStr), cur)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="p-5 rounded-2xl bg-[var(--bg-muted)] space-y-2.5 text-sm">
            <h2 className="font-bold text-base pb-1 border-b border-[var(--border-subtle)]">
              Reconciliation Summary
            </h2>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Master Budget Cap:</span>
              <span className="font-mono font-semibold">
                {summary.hasMasterBudget
                  ? formatCurrency(BigInt(summary.masterBudgetMinorStr), cur)
                  : "Unbounded"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Gross Verified Income:</span>
              <span className="font-mono font-semibold">
                {formatCurrency(BigInt(summary.totalIncomeMinorStr), cur)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Settled Expenditure:</span>
              <span className="font-mono font-semibold">
                -{formatCurrency(BigInt(summary.totalExpenseMinorStr), cur)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">
                Configured Tax Reserve ({taxPct}%):
              </span>
              <span className="font-mono font-semibold">
                -{formatCurrency(BigInt(summary.taxReserveMinorStr), cur)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">
                Pending Unsettled Commitments:
              </span>
              <span className="font-mono">
                {formatCurrency(BigInt(summary.pendingExpenseMinorStr), cur)}
              </span>
            </div>
            <div className="flex justify-between pt-2.5 border-t border-[var(--border-subtle)] text-base font-extrabold">
              <span>Net Spendable Balance:</span>
              <span className="font-mono text-[var(--brand)]">
                {formatCurrency(BigInt(summary.netBalanceMinorStr), cur)}
              </span>
            </div>
          </div>
        </div>

        <footer className="pt-4 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)] flex flex-col sm:flex-row justify-between gap-2">
          <span>
            Computed deterministically using 64-bit integer minor-unit
            arithmetic.
          </span>
          <span>CashFlowMate v2 · Savings Rate: {summary.savingsRatePct}%</span>
        </footer>
      </article>
    </div>
  );
}
