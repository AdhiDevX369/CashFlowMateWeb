"use client";

import { useRef, useState, useTransition } from "react";
import {
  Wallet,
  Plus,
  Trash2,
  Tag,
  AlertCircle,
  CheckCircle2,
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

  // Budget form state
  const [name, setName] = useState("Monthly Master Budget");
  const [categoryId, setCategoryId] = useState("");
  const [amountMajor, setAmountMajor] = useState("");
  const [periodStart, setPeriodStart] = useState(snapshot.periodStart);
  const [periodEnd, setPeriodEnd] = useState(snapshot.periodEnd);
  const [alertThresholdPct, setAlertThresholdPct] = useState("80");
  const [notes, setNotes] = useState("");

  // Custom category form state
  const [catName, setCatName] = useState("");
  const [catKind, setCatKind] = useState<"expense" | "income">("expense");
  const [catGroup, setCatGroup] = useState<
    "personal" | "work" | "donation" | "investment" | "custom"
  >("personal");
  const [catColor, setCatColor] = useState("#3C8775");

  // Native confirmation <dialog>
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
        alertThresholdPct: Number(alertThresholdPct),
        notes,
      });

      if (!res.ok) {
        setFeedback({ type: "err", text: res.error || "Failed to save budget." });
        return;
      }
      setAmountMajor("");
      setNotes("");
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
        groupType: catGroup,
        color: catColor,
        icon: "tag",
      });
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: res.error || "Could not create category.",
        });
        return;
      }
      setCatName("");
      setFeedback({ type: "ok", text: "Dynamic category created!" });
    });
  };

  const confirmDelete = () => {
    if (!targetDeleteBudget) return;
    const id = targetDeleteBudget.id;
    startTransition(async () => {
      await deleteBudgetAction(id);
      confirmDialogRef.current?.close();
      setTargetDeleteBudget(null);
    });
  };

  return (
    <div className="space-y-8">
      <div>
        <h1
          id="main-content"
          tabIndex={-1}
          className="text-2xl sm:text-3xl font-extrabold tracking-tight"
        >
          Dynamic Budgets &amp; Categories (BAPP)
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Set overall cycle caps, per-category guardrails, custom alert
          thresholds, and dynamic categories.
        </p>
      </div>

      {feedback && (
        <div
          role={feedback.type === "err" ? "alert" : "status"}
          className={`p-3.5 rounded-xl border text-sm flex items-center gap-2.5 ${
            feedback.type === "err"
              ? "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
          }`}
        >
          {feedback.type === "err" ? (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Create Budget Form */}
        <section className="lg:col-span-7 cfm-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[var(--brand)]" aria-hidden="true" />
            <h2 id="budget-form-heading" className="text-lg font-bold">
              Create or Update Budget Cap
            </h2>
          </div>

          <form
            onSubmit={handleCreateBudget}
            aria-labelledby="budget-form-heading"
            className="space-y-4"
          >
            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="b-scope"
                  className="block text-sm font-semibold"
                >
                  Budget Scope
                </label>
                <select
                  id="b-scope"
                  value={categoryId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCategoryId(val);
                    const cat = expenseCategories.find((c) => c.id === val);
                    setName(
                      cat ? `${cat.name} Cap` : "Monthly Master Budget"
                    );
                  }}
                  className="cfm-input"
                >
                  <option value="">Overall Master Budget (All Expenses)</option>
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      Category: {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="b-name" className="block text-sm font-semibold">
                  Budget Title <span aria-hidden="true">*</span>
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
            </div>

            <div className="grid sm:grid-cols-3 gap-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="b-amount"
                  className="block text-sm font-semibold"
                >
                  Limit ({cur}) <span aria-hidden="true">*</span>
                </label>
                <input
                  id="b-amount"
                  type="text"
                  inputMode="decimal"
                  required
                  pattern="\d+(\.\d{1,2})?"
                  placeholder="100000.00"
                  value={amountMajor}
                  onChange={(e) => setAmountMajor(e.target.value)}
                  className="cfm-input font-mono"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="b-start"
                  className="block text-sm font-semibold"
                >
                  Start Date <span aria-hidden="true">*</span>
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

              <div className="space-y-1">
                <label htmlFor="b-end" className="block text-sm font-semibold">
                  End Date <span aria-hidden="true">*</span>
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

            <div className="grid sm:grid-cols-2 gap-3.5 items-end">
              <div className="space-y-1">
                <label
                  htmlFor="b-threshold"
                  className="block text-sm font-semibold"
                >
                  Early Warning Alert ({alertThresholdPct}%)
                </label>
                <input
                  id="b-threshold"
                  type="range"
                  min={40}
                  max={100}
                  step={5}
                  value={alertThresholdPct}
                  onChange={(e) => setAlertThresholdPct(e.target.value)}
                  className="w-full h-10"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="b-notes"
                  className="block text-sm font-semibold"
                >
                  Goal Note (optional)
                </label>
                <input
                  id="b-notes"
                  type="text"
                  maxLength={200}
                  placeholder="Keep dining within 15% of salary"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="cfm-input"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="cfm-btn-primary"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              {isPending ? "Saving..." : "Save Budget Guardrail"}
            </button>
          </form>
        </section>

        {/* Dynamic Category Builder */}
        <section className="lg:col-span-5 cfm-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Tag className="w-5 h-5 text-[var(--brand)]" aria-hidden="true" />
            <h2 id="cat-form-heading" className="text-lg font-bold">
              Custom Category Creator
            </h2>
          </div>

          <form
            onSubmit={handleCreateCategory}
            aria-labelledby="cat-form-heading"
            className="space-y-3.5"
          >
            <div className="space-y-1">
              <label htmlFor="cat-name" className="block text-sm font-semibold">
                Category Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="cat-name"
                type="text"
                required
                maxLength={50}
                placeholder="e.g. Cloud Servers, Healthcare, Education"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="cfm-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="cat-kind"
                  className="block text-sm font-semibold"
                >
                  Flow Type
                </label>
                <select
                  id="cat-kind"
                  value={catKind}
                  onChange={(e) =>
                    setCatKind(e.target.value as "expense" | "income")
                  }
                  className="cfm-input"
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="cat-group"
                  className="block text-sm font-semibold"
                >
                  Allocation Group
                </label>
                <select
                  id="cat-group"
                  value={catGroup}
                  onChange={(e) =>
                    setCatGroup(
                      e.target.value as
                        | "personal"
                        | "work"
                        | "donation"
                        | "investment"
                        | "custom"
                    )
                  }
                  className="cfm-input"
                >
                  <option value="personal">Personal</option>
                  <option value="work">Work / Business</option>
                  <option value="donation">Donations</option>
                  <option value="investment">Investment</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label htmlFor="cat-color" className="text-sm font-semibold">
                Badge Color
              </label>
              <input
                id="cat-color"
                type="color"
                value={catColor}
                onChange={(e) => setCatColor(e.target.value)}
                className="w-14 h-10 rounded-lg border border-[var(--border-subtle)] cursor-pointer bg-transparent"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="cfm-btn-secondary w-full"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add Custom Category
            </button>
          </form>

          <div className="pt-3 border-t border-[var(--border-subtle)]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              Active Categories ({snapshot.categories.length})
            </p>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {snapshot.categories.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: c.color }}
                  />
                  {c.name}
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Active Budgets Grid */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold">Active Cycle Budgets</h2>
        {snapshot.budgetAlerts.length === 0 ? (
          <div className="cfm-card p-8 text-center text-[var(--text-muted)] text-sm">
            No budgets set for this billing period yet. Create a Master Budget
            or Category Cap above.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {snapshot.budgetAlerts.map((b) => {
              const remainingBig = BigInt(b.remainingMinorStr);
              return (
                <article key={b.id} className="cfm-card p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: b.categoryColor }}
                        />
                        {b.categoryName}
                      </span>
                      <h3 className="font-bold text-base mt-0.5">{b.name}</h3>
                      <p className="text-[11px] font-mono text-[var(--text-muted)]">
                        {b.periodStart} → {b.periodEnd}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete budget ${b.name}`}
                      onClick={() => {
                        setTargetDeleteBudget(b);
                        confirmDialogRef.current?.showModal();
                      }}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>Utilization: {b.utilizationPct}%</span>
                      <span>Alert @ {b.alertThresholdPct}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[var(--bg-muted)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          b.isExceeded
                            ? "bg-rose-500"
                            : b.isOverThreshold
                              ? "bg-amber-500"
                              : "bg-[var(--accent-red)]"
                        }`}
                        style={{ width: `${Math.min(100, b.utilizationPct)}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                    <div>
                      <p className="text-[var(--text-muted)]">Limit</p>
                      <p className="font-bold font-mono">
                        {formatCurrency(BigInt(b.limitMinorStr), cur, {
                          compact: true,
                        })}
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--text-muted)]">Spent</p>
                      <p className="font-bold font-mono">
                        {formatCurrency(BigInt(b.spentMinorStr), cur, {
                          compact: true,
                        })}
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--text-muted)]">
                        {remainingBig >= 0n ? "Remaining" : "Overrun"}
                      </p>
                      <p
                        className={`font-bold font-mono ${
                          remainingBig < 0n
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {formatCurrency(remainingBig, cur, { compact: true })}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Native <dialog> Destructive Confirmation (autofocus on safe Cancel action) */}
      <dialog
        ref={confirmDialogRef}
        aria-labelledby="del-budget-title"
        onClose={() => {
          if (confirmDialogRef.current)
            confirmDialogRef.current.returnValue = "";
          setTargetDeleteBudget(null);
        }}
      >
        <div className="p-6 space-y-4">
          <h1 id="del-budget-title" className="text-lg font-bold">
            Remove budget guardrail?
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Are you sure you want to delete{" "}
            <strong>{targetDeleteBudget?.name}</strong>? Your underlying
            transactions will remain untouched.
          </p>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              autoFocus
              onClick={() => confirmDialogRef.current?.close()}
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
              {isPending ? "Deleting..." : "Delete Budget"}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
