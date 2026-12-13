"use client";

import { useRef, useState, useTransition } from "react";
import {
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
} from "lucide-react";
import type {
  BudgetStatusDTO,
  CategoryDTO,
  DashboardSnapshot,
} from "@/lib/finance/queries";
import { formatCurrency } from "@/lib/finance/money";
import {
  upsertBudgetAction,
  deleteBudgetAction,
  createCategoryAction,
} from "@/app/actions/finance";

export function BudgetsClient({ snapshot }: { snapshot: DashboardSnapshot }) {
  const cur = snapshot.profile.preferredCurrency;
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [showForm, setShowForm] = useState(snapshot.budgetAlerts.length === 0);
  const [showCategories, setShowCategories] = useState(false);

  const [name, setName] = useState("Monthly budget");
  const [categoryId, setCategoryId] = useState("");
  const [amountMajor, setAmountMajor] = useState("");
  const [periodStart, setPeriodStart] = useState(snapshot.periodStart);
  const [periodEnd, setPeriodEnd] = useState(snapshot.periodEnd);

  const [catName, setCatName] = useState("");
  const [catKind, setCatKind] = useState<"expense" | "income">("expense");

  const confirmDialogRef = useRef<HTMLDialogElement>(null);
  const [targetDeleteBudget, setTargetDeleteBudget] =
    useState<BudgetStatusDTO | null>(null);

  const expenseCategories: CategoryDTO[] = snapshot.categories.filter(
    (c) => c.kind === "expense"
  );

  const handleCreateBudget = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await upsertBudgetAction({
        name,
        categoryId: categoryId || null,
        amountMajor,
        periodStart,
        periodEnd,
        alertThresholdPct: 80,
        notes: "",
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error || "Could not save." });
        return;
      }
      setAmountMajor("");
      setShowForm(false);
      setFeedback({ type: "ok", text: res.message || "Budget saved." });
    });
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createCategoryAction({
        name: catName,
        kind: catKind,
        groupType: "personal",
        color: catKind === "income" ? "#2e7d32" : "#e03d3d",
        icon: "tag",
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error || "Could not create." });
        return;
      }
      setCatName("");
      setFeedback({ type: "ok", text: "Category added." });
    });
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1
            id="main-content"
            tabIndex={-1}
            className="text-[1.65rem] font-extrabold tracking-tight"
          >
            Budgets
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Set a monthly limit and watch how much is left.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="cfm-btn-primary text-sm shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.type === "err" ? "alert" : "status"}
          className={`p-3.5 rounded-2xl text-sm flex items-center gap-2.5 ${
            feedback.type === "err"
              ? "bg-rose-500/10 text-rose-700"
              : "bg-emerald-500/10 text-emerald-800"
          }`}
        >
          {feedback.type === "err" ? (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          {feedback.text}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreateBudget} className="cfm-card p-5 space-y-4">
          <h2 className="font-bold">New budget</h2>
          <div className="space-y-1.5">
            <label htmlFor="b-amount" className="text-sm font-semibold">
              Limit ({cur})
            </label>
            <input
              id="b-amount"
              type="text"
              inputMode="decimal"
              required
              pattern="\d+(\.\d{1,2})?"
              placeholder="50000"
              value={amountMajor}
              onChange={(e) => setAmountMajor(e.target.value)}
              className="cfm-input text-lg font-semibold"
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="b-scope" className="text-sm font-semibold">
              Applies to
            </label>
            <select
              id="b-scope"
              value={categoryId}
              onChange={(e) => {
                const val = e.target.value;
                setCategoryId(val);
                const cat = expenseCategories.find((c) => c.id === val);
                setName(cat ? `${cat.name} budget` : "Monthly budget");
              }}
              className="cfm-input"
            >
              <option value="">Everything</option>
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="b-name" className="text-sm font-semibold">
              Name
            </label>
            <input
              id="b-name"
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="cfm-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="b-start" className="text-sm font-semibold">
                From
              </label>
              <input
                id="b-start"
                type="date"
                required
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="cfm-input"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="b-end" className="text-sm font-semibold">
                To
              </label>
              <input
                id="b-end"
                type="date"
                required
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="cfm-input"
              />
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button type="submit" disabled={isPending} className="cfm-btn-primary">
              {isPending ? "Saving…" : "Save budget"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="cfm-btn-secondary"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {snapshot.budgetAlerts.length === 0 ? (
        <div className="cfm-card p-10 text-center space-y-2">
          <p className="font-semibold">No budgets yet</p>
          <p className="text-sm text-[var(--text-muted)]">
            Add one monthly limit to track spending at a glance.
          </p>
        </div>
      ) : (
        <ul className="space-y-3" role="list">
          {snapshot.budgetAlerts.map((b) => {
            const remaining = BigInt(b.remainingMinorStr);
            return (
              <li key={b.id} className="cfm-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{b.name}</p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {b.categoryName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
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
                    <button
                      type="button"
                      aria-label={`Delete ${b.name}`}
                      onClick={() => {
                        setTargetDeleteBudget(b);
                        confirmDialogRef.current?.showModal();
                      }}
                      className="p-2 rounded-full text-[var(--text-soft)] hover:text-[var(--negative)] hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="h-2.5 rounded-full bg-[var(--bg-muted)] overflow-hidden">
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

                <div className="flex justify-between text-sm">
                  <span className="text-[var(--text-muted)]">
                    Spent{" "}
                    <strong className="text-[var(--text-main)]">
                      {formatCurrency(BigInt(b.spentMinorStr), cur)}
                    </strong>
                  </span>
                  <span className="text-[var(--text-muted)]">
                    {remaining >= 0n ? "Left" : "Over"}{" "}
                    <strong
                      className={
                        remaining < 0n
                          ? "text-[var(--negative)]"
                          : "text-[var(--positive)]"
                      }
                    >
                      {formatCurrency(remaining < 0n ? -remaining : remaining, cur)}
                    </strong>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        onClick={() => setShowCategories((v) => !v)}
        className="flex items-center gap-2 text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)]"
        aria-expanded={showCategories}
      >
        <ChevronDown
          className={`w-4 h-4 transition-transform ${showCategories ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
        Categories ({snapshot.categories.length})
      </button>

      {showCategories && (
        <section className="cfm-card p-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            {snapshot.categories.map((c) => (
              <span
                key={c.id}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-[var(--bg-chip)]"
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: c.color }}
                />
                {c.name}
              </span>
            ))}
          </div>

          <form onSubmit={handleCreateCategory} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              maxLength={50}
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="New category name"
              className="cfm-input flex-1"
            />
            <select
              value={catKind}
              onChange={(e) => setCatKind(e.target.value as "expense" | "income")}
              className="cfm-input sm:w-36"
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
            <button type="submit" disabled={isPending} className="cfm-btn-secondary text-sm">
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add
            </button>
          </form>
        </section>
      )}

      <dialog
        ref={confirmDialogRef}
        aria-labelledby="del-budget-title"
        onClose={() => setTargetDeleteBudget(null)}
      >
        <div className="p-6 space-y-4">
          <h1 id="del-budget-title" className="text-lg font-bold">
            Delete this budget?
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            <strong>{targetDeleteBudget?.name}</strong> will be removed.
            Transactions stay as they are.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => confirmDialogRef.current?.close()}
              className="cfm-btn-secondary"
            >
              Keep it
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                if (!targetDeleteBudget) return;
                const id = targetDeleteBudget.id;
                startTransition(async () => {
                  await deleteBudgetAction(id);
                  confirmDialogRef.current?.close();
                  setTargetDeleteBudget(null);
                });
              }}
              className="cfm-btn-primary !bg-rose-600"
            >
              {isPending ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
