"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Download,
  Upload,
  ChevronRight,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type { CategoryDTO, TransactionDTO } from "@/lib/finance/queries";
import { formatCurrency } from "@/lib/finance/money";
import {
  deleteTransactionAction,
  renameExistingTransactionTitlesAction,
} from "@/app/actions/finance";
import { TransactionDialog } from "./TransactionDialog";
import { ImportSheetDialog } from "./ImportSheetDialog";

export function TransactionsClient({
  items,
  categories,
  currency,
  nextCursor,
  hasMore,
  activeFilters,
}: {
  items: TransactionDTO[];
  categories: CategoryDTO[];
  currency: string;
  nextCursor: string | null;
  hasMore: boolean;
  activeFilters: {
    q?: string;
    kind?: string;
    status?: string;
    groupType?: string;
    categoryId?: string;
    from?: string;
    to?: string;
  };
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionDTO | null>(null);
  const [deletingTx, setDeletingTx] = useState<TransactionDTO | null>(null);
  const [renameMsg, setRenameMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const exportCsv = () => {
    const header = [
      "Date",
      "Title",
      "Kind",
      "Status",
      "Group",
      "Category",
      "Amount",
      "Currency",
      "Description",
    ];
    const rows = items.map((t) => [
      t.occurredAt,
      `"${t.title.replace(/"/g, '""')}"`,
      t.kind,
      t.status,
      t.groupType,
      `"${t.categoryName.replace(/"/g, '""')}"`,
      t.kind === "expense" ? `-${t.amountMajorStr}` : t.amountMajorStr,
      t.currency,
      `"${(t.description || "").replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cashflowmate-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const confirmDelete = () => {
    if (!deletingTx) return;
    const id = deletingTx.id;
    startTransition(async () => {
      await deleteTransactionAction(id);
      deleteDialogRef.current?.close();
      setDeletingTx(null);
    });
  };

  const buildNextUrl = () => {
    if (!nextCursor) return "#";
    const params = new URLSearchParams();
    Object.entries(activeFilters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    params.set("cursor", nextCursor);
    return `/transactions?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            id="main-content"
            tabIndex={-1}
            className="text-2xl sm:text-3xl font-extrabold tracking-tight"
          >
            Transactions
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Search, add, or import from Excel.
            {renameMsg ? ` · ${renameMsg}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isPending || items.length === 0}
            onClick={() => {
              setRenameMsg(null);
              startTransition(async () => {
                const res = await renameExistingTransactionTitlesAction();
                setRenameMsg(res.message || res.error || null);
              });
            }}
            className="cfm-btn-secondary text-sm"
            title="Rename old bank memo titles with AI"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            {isPending ? "Renaming…" : "Clean names"}
          </button>
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="cfm-btn-secondary text-sm"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            Import Excel
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={items.length === 0}
            className="cfm-btn-secondary text-sm"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Export
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setDialogOpen(true);
            }}
            className="cfm-btn-primary text-sm"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add
          </button>
        </div>
      </div>

      {/* Semantic <search> Landmark Form per Modern Web Guidance */}
      <search className="cfm-card p-4">
        <form
          action="/transactions"
          method="GET"
          className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div className="lg:col-span-2 space-y-1">
            <label htmlFor="filter-q" className="block text-xs font-semibold">
              Search title or notes
            </label>
            <input
              id="filter-q"
              name="q"
              type="search"
              defaultValue={activeFilters.q || ""}
              autoCorrect="off"
              spellCheck={false}
              placeholder="Groceries, salary, rent..."
              className="cfm-input !min-h-[40px] text-sm"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="filter-kind" className="block text-xs font-semibold">
              Flow Type
            </label>
            <select
              id="filter-kind"
              name="kind"
              defaultValue={activeFilters.kind || "all"}
              className="cfm-input !min-h-[40px] text-sm"
            >
              <option value="all">All Flows</option>
              <option value="expense">Expenses</option>
              <option value="income">Income</option>
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="filter-status"
              className="block text-xs font-semibold"
            >
              Status
            </label>
            <select
              id="filter-status"
              name="status"
              defaultValue={activeFilters.status || "all"}
              className="cfm-input !min-h-[40px] text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="done">Done (Settled)</option>
              <option value="ongoing">Ongoing</option>
              <option value="pending">Pending</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="filter-cat" className="block text-xs font-semibold">
              Category
            </label>
            <select
              id="filter-cat"
              name="categoryId"
              defaultValue={activeFilters.categoryId || "all"}
              className="cfm-input !min-h-[40px] text-sm"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="cfm-btn-primary !min-h-[40px] text-sm flex-1"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              Filter
            </button>
            <Link
              href="/transactions"
              aria-label="Reset filters"
              className="cfm-btn-secondary !min-h-[40px] !px-3"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </form>
      </search>

      {/* Responsive @container Data Table */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Filtered transactions ledger"
        className="table-wrapper"
      >
        <table className="cfm-table">
          <caption className="visually-hidden">
            Keyset paginated transactions list
          </caption>
          <thead>
            <tr>
              <th scope="col">Transaction</th>
              <th scope="col">Category</th>
              <th scope="col">Group</th>
              <th scope="col">Date</th>
              <th scope="col">Status</th>
              <th scope="col" className="text-right">
                Amount
              </th>
              <th scope="col" className="text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="text-center py-10 text-[var(--text-muted)]"
                >
                  No transactions match the current filter criteria.
                </td>
              </tr>
            ) : (
              items.map((tx) => (
                <tr key={tx.id} className="hover:bg-[var(--bg-muted)]/40">
                  <th scope="row" className="font-semibold">
                    <div>
                      <p>{tx.title}</p>
                      {tx.description && (
                        <p className="text-xs font-normal text-[var(--text-muted)] truncate max-w-xs">
                          {tx.description}
                        </p>
                      )}
                    </div>
                  </th>
                  <td data-label="Category">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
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
                  <td data-label="Actions" className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Edit ${tx.title}`}
                        onClick={() => {
                          setEditingTx(tx);
                          setDialogOpen(true);
                        }}
                        className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--brand)] hover:bg-[var(--bg-muted)]"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${tx.title}`}
                        onClick={() => {
                          setDeletingTx(tx);
                          deleteDialogRef.current?.showModal();
                        }}
                        className="p-2 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Keyset Cursor Pagination Controls */}
      <div className="flex items-center justify-between text-sm">
        <p className="text-xs text-[var(--text-muted)]">
          Showing {items.length} row(s) via keyset cursor index
        </p>
        <div className="flex items-center gap-2">
          {hasMore && nextCursor && (
            <Link href={buildNextUrl()} className="cfm-btn-secondary text-sm">
              Next Cursor Page
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      <TransactionDialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditingTx(null);
        }}
        categories={categories}
        currency={currency}
        initialTx={editingTx}
      />

      <ImportSheetDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        categories={categories}
      />

      <dialog
        ref={deleteDialogRef}
        aria-labelledby="del-tx-title"
        onClose={() => {
          if (deleteDialogRef.current) deleteDialogRef.current.returnValue = "";
          setDeletingTx(null);
        }}
      >
        <div className="p-6 space-y-4">
          <h1 id="del-tx-title" className="text-lg font-bold">
            Delete transaction?
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Permanently remove <strong>{deletingTx?.title}</strong> from your
            ledger? Monthly rollups will automatically recalculate.
          </p>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              autoFocus
              onClick={() => deleteDialogRef.current?.close()}
              className="cfm-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={confirmDelete}
              className="cfm-btn-primary !bg-rose-600"
            >
              {isPending ? "Deleting..." : "Delete"}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
