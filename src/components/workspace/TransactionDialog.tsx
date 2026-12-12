"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { X, PlusCircle, Save, AlertCircle } from "lucide-react";
import type { CategoryDTO, TransactionDTO } from "@/lib/finance/queries";
import { upsertTransactionAction } from "@/app/actions/finance";

interface TransactionDialogProps {
  open: boolean;
  onClose: () => void;
  categories: CategoryDTO[];
  currency: string;
  initialTx?: TransactionDTO | null;
}

export function TransactionDialog({
  open,
  onClose,
  categories,
  currency,
  initialTx,
}: TransactionDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);
  const [kind, setKind] = useState<"income" | "expense">("expense");
  const [title, setTitle] = useState("");
  const [amountMajor, setAmountMajor] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [groupType, setGroupType] = useState<
    "personal" | "work" | "donation" | "investment" | "custom"
  >("personal");
  const [status, setStatus] = useState<"done" | "ongoing" | "pending">("done");
  const [occurredAt, setOccurredAt] = useState(todayIso);
  const [description, setDescription] = useState("");
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringInterval, setRecurringInterval] = useState<
    "weekly" | "monthly" | "yearly"
  >("monthly");
  const [idempotencyKey, setIdempotencyKey] = useState("");

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    if (open) {
      setError(null);
      if (initialTx) {
        setKind(initialTx.kind);
        setTitle(initialTx.title);
        setAmountMajor(initialTx.amountMajorStr);
        setCategoryId(initialTx.categoryId || "");
        setGroupType(initialTx.groupType);
        setStatus(initialTx.status);
        setOccurredAt(initialTx.occurredAt);
        setDescription(initialTx.description || "");
        setIsRecurring(initialTx.isRecurring);
        setRecurringInterval(initialTx.recurringInterval || "monthly");
        setIdempotencyKey("");
      } else {
        setKind("expense");
        setTitle("");
        setAmountMajor("");
        const firstExp = categories.find((c) => c.kind === "expense");
        setCategoryId(firstExp?.id || "");
        setGroupType(firstExp?.groupType || "personal");
        setStatus("done");
        setOccurredAt(new Date().toISOString().slice(0, 10));
        setDescription("");
        setIsRecurring(false);
        setRecurringInterval("monthly");
        setIdempotencyKey(crypto.randomUUID());
      }
      if (!dlg.open) {
        dlg.showModal();
      }
    } else if (dlg.open) {
      dlg.close();
    }
  }, [open, initialTx, categories]);

  const filteredCategories = categories.filter((c) => c.kind === kind);

  const handleKindChange = (nextKind: "income" | "expense") => {
    setKind(nextKind);
    const match = categories.find((c) => c.kind === nextKind);
    setCategoryId(match?.id || "");
    if (match) {
      setGroupType(match.groupType);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await upsertTransactionAction({
        id: initialTx?.id,
        title,
        description,
        amountMajor,
        kind,
        status,
        groupType,
        categoryId: categoryId || null,
        occurredAt,
        isRecurring,
        recurringInterval: isRecurring ? recurringInterval : null,
        idempotencyKey: initialTx ? undefined : idempotencyKey,
      });

      if (!res.ok) {
        setError(res.error || "Could not save transaction.");
        return;
      }
      onClose();
    });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="tx-dialog-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        onClose();
      }}
    >
      <div className="p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3.5">
          <h1 id="tx-dialog-title" className="text-xl font-bold">
            {initialTx ? "Edit Transaction" : "Record Transaction"}
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* 2-option radio group per Modern Web Guidance Forms Decision Matrix */}
          <fieldset className="space-y-1.5">
            <legend className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Transaction Type
            </legend>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {(["expense", "income"] as const).map((k) => (
                <label
                  key={k}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border font-semibold text-sm cursor-pointer transition ${
                    kind === k
                      ? k === "expense"
                        ? "border-rose-500 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                        : "border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                      : "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-muted)]"
                  }`}
                >
                  <input
                    type="radio"
                    name="kind"
                    value={k}
                    checked={kind === k}
                    onChange={() => handleKindChange(k)}
                    className="accent-current"
                  />
                  {k === "expense" ? "Expense (-)" : "Income (+)"}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label htmlFor="tx-title" className="block text-sm font-semibold">
                Title <span aria-hidden="true">*</span>
              </label>
              <input
                id="tx-title"
                name="title"
                type="text"
                required
                autoFocus
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Weekly Groceries"
                className="cfm-input"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="tx-amount"
                className="block text-sm font-semibold"
              >
                Amount ({currency}) <span aria-hidden="true">*</span>
              </label>
              <input
                id="tx-amount"
                name="amountMajor"
                type="text"
                inputMode="decimal"
                required
                pattern="\d+(\.\d{1,2})?"
                value={amountMajor}
                onChange={(e) => setAmountMajor(e.target.value)}
                placeholder="2500.00"
                className="cfm-input font-mono"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3.5">
            <div className="space-y-1">
              <label
                htmlFor="tx-category"
                className="block text-sm font-semibold"
              >
                Category
              </label>
              <select
                id="tx-category"
                name="categoryId"
                value={categoryId}
                onChange={(e) => {
                  const id = e.target.value;
                  setCategoryId(id);
                  const found = categories.find((c) => c.id === id);
                  if (found) setGroupType(found.groupType);
                }}
                className="cfm-input"
              >
                <option value="">Uncategorized</option>
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="tx-group" className="block text-sm font-semibold">
                Allocation Group
              </label>
              <select
                id="tx-group"
                name="groupType"
                value={groupType}
                onChange={(e) =>
                  setGroupType(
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

            <div className="space-y-1">
              <label htmlFor="tx-date" className="block text-sm font-semibold">
                Date <span aria-hidden="true">*</span>
              </label>
              <input
                id="tx-date"
                name="occurredAt"
                type="date"
                required
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                className="cfm-input"
              />
            </div>
          </div>

          {/* 3-option status radio per Forms Matrix */}
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-semibold">Settlement Status</legend>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { val: "done", label: "Settled (Done)" },
                  { val: "ongoing", label: "Ongoing" },
                  { val: "pending", label: "Pending" },
                ] as const
              ).map((st) => (
                <label
                  key={st.val}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                    status === st.val
                      ? "border-[var(--brand)] bg-emerald-500/10 text-[var(--text-main)]"
                      : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                  }`}
                >
                  <input
                    type="radio"
                    name="status"
                    value={st.val}
                    checked={status === st.val}
                    onChange={() => setStatus(st.val)}
                  />
                  {st.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="space-y-1">
            <label htmlFor="tx-desc" className="block text-sm font-semibold">
              Notes (optional)
            </label>
            <textarea
              id="tx-desc"
              name="description"
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional context or receipt note..."
              className="cfm-input !min-h-[68px]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2.5">
              <input
                id="tx-recurring"
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="w-4 h-4"
              />
              <label htmlFor="tx-recurring" className="text-sm font-medium">
                Recurring schedule
              </label>
              {isRecurring && (
                <select
                  aria-label="Recurring frequency"
                  value={recurringInterval}
                  onChange={(e) =>
                    setRecurringInterval(
                      e.target.value as "weekly" | "monthly" | "yearly"
                    )
                  }
                  className="cfm-input !w-auto !min-h-[36px] !py-1 !px-2.5 text-xs"
                >
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="cfm-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="cfm-btn-primary"
            >
              {initialTx ? (
                <>
                  <Save className="w-4 h-4" aria-hidden="true" />
                  {isPending ? "Saving..." : "Save Changes"}
                </>
              ) : (
                <>
                  <PlusCircle className="w-4 h-4" aria-hidden="true" />
                  {isPending ? "Recording..." : "Add Transaction"}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
