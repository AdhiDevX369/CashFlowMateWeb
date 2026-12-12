"use client";

import { useRef, useState, useTransition } from "react";
import {
  Save,
  Trash2,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import type { UserWorkspaceProfile } from "@/lib/finance/queries";
import { SUPPORTED_CURRENCIES } from "@/lib/finance/money";
import {
  updateProfileSettingsAction,
  purgeAiFootprintAction,
} from "@/app/actions/finance";
import { ThemeToggle } from "@/components/ThemeToggle";

export function SettingsClient({ profile }: { profile: UserWorkspaceProfile }) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [preferredCurrency, setPreferredCurrency] = useState(
    profile.preferredCurrency
  );
  const [billingCycleDay, setBillingCycleDay] = useState(
    String(profile.billingCycleDay)
  );
  const [taxRatePct, setTaxRatePct] = useState(
    String(profile.taxRateBps / 100)
  );
  const [aiConsentEnabled, setAiConsentEnabled] = useState(
    profile.aiConsentEnabled
  );

  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const purgeDialogRef = useRef<HTMLDialogElement>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);

    startTransition(async () => {
      const res = await updateProfileSettingsAction({
        displayName,
        preferredCurrency,
        billingCycleDay: Number(billingCycleDay),
        taxRatePct: Number(taxRatePct),
        aiConsentEnabled,
      });

      if (!res.ok) {
        setStatus({ type: "err", text: res.error || "Could not save." });
        return;
      }
      setStatus({ type: "ok", text: res.message || "Settings updated." });
    });
  };

  const handlePurgeAi = () => {
    startTransition(async () => {
      const res = await purgeAiFootprintAction();
      purgeDialogRef.current?.close();
      setStatus({
        type: res.ok ? "ok" : "err",
        text: res.message || res.error || "Completed.",
      });
    });
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1
          id="main-content"
          tabIndex={-1}
          className="text-2xl sm:text-3xl font-extrabold tracking-tight"
        >
          Workspace &amp; Ethical AI Settings
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Configure dynamic currency, billing cycle window, report tax rate,
          theme override, and AI data sovereignty.
        </p>
      </div>

      {status && (
        <div
          role={status.type === "err" ? "alert" : "status"}
          className={`p-3.5 rounded-xl border text-sm flex items-center gap-2.5 ${
            status.type === "err"
              ? "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
          }`}
        >
          {status.type === "err" ? (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{status.text}</span>
        </div>
      )}

      {/* Appearance Settings Surface (3-state control per Modern Web Guidance dark-mode-toggle) */}
      <section className="cfm-card p-6 space-y-3">
        <h2 className="text-lg font-bold">Color Theme</h2>
        <p className="text-xs text-[var(--text-muted)]">
          Follow your operating system automatically or pin an explicit theme
          for this device.
        </p>
        <ThemeToggle variant="segmented" />
      </section>

      {/* Dynamic Finance & AI Consent Form */}
      <form onSubmit={handleSave} className="cfm-card p-6 space-y-5">
        <h2 className="text-lg font-bold">Dynamic Financial Parameters</h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="set-name" className="block text-sm font-semibold">
              Display Name <span aria-hidden="true">*</span>
            </label>
            <input
              id="set-name"
              type="text"
              required
              maxLength={80}
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="cfm-input"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="set-currency"
              className="block text-sm font-semibold"
            >
              Workspace Currency
            </label>
            <select
              id="set-currency"
              value={preferredCurrency}
              onChange={(e) => setPreferredCurrency(e.target.value)}
              className="cfm-input"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="set-cycle" className="block text-sm font-semibold">
              Monthly Billing Cycle Start Day (1–28)
            </label>
            <input
              id="set-cycle"
              type="number"
              min={1}
              max={28}
              required
              value={billingCycleDay}
              onChange={(e) => setBillingCycleDay(e.target.value)}
              className="cfm-input font-mono"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="set-tax" className="block text-sm font-semibold">
              Statement Tax / Reserve Deduction (%)
            </label>
            <input
              id="set-tax"
              type="number"
              min={0}
              max={60}
              step="0.25"
              required
              value={taxRatePct}
              onChange={(e) => setTaxRatePct(e.target.value)}
              className="cfm-input font-mono"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--border-subtle)] flex items-start gap-3">
          <input
            id="set-ai-consent"
            type="checkbox"
            checked={aiConsentEnabled}
            onChange={(e) => setAiConsentEnabled(e.target.checked)}
            className="w-4 h-4 mt-1"
          />
          <div>
            <label
              htmlFor="set-ai-consent"
              className="block text-sm font-semibold"
            >
              Enable Ethical Small-RAG AI Advisor (OpenRouter Gemini 3.5 Flash)
            </label>
            <p className="text-xs text-[var(--text-muted)]">
              Allows PII-redacted summaries and custom notes to be embedded and
              queried with full audit trace logging. You can revoke this consent
              at any time.
            </p>
          </div>
        </div>

        <button type="submit" disabled={isPending} className="cfm-btn-primary">
          <Save className="w-4 h-4" aria-hidden="true" />
          {isPending ? "Saving..." : "Save Workspace Settings"}
        </button>
      </form>

      {/* Ethical AI Right to Erasure */}
      <section className="cfm-card p-6 border-rose-500/40 space-y-3">
        <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
          <ShieldAlert className="w-5 h-5" aria-hidden="true" />
          <h2 className="text-lg font-bold">
            AI Data Sovereignty &amp; Right to Erasure
          </h2>
        </div>
        <p className="text-sm text-[var(--text-muted)]">
          Permanently delete all your AI audit traces, vector embeddings, and
          private RAG financial notes from PostgreSQL (<code>pgvector</code>)
          without affecting your financial transactions or budgets.
        </p>
        <button
          type="button"
          onClick={() => purgeDialogRef.current?.showModal()}
          className="cfm-btn-secondary !border-rose-500/50 !text-rose-600 dark:!text-rose-400 text-sm"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
          Purge All AI Traces &amp; Embeddings
        </button>
      </section>

      <dialog
        ref={purgeDialogRef}
        aria-labelledby="purge-ai-title"
        onClose={() => {
          if (purgeDialogRef.current) purgeDialogRef.current.returnValue = "";
        }}
      >
        <div className="p-6 space-y-4">
          <h1 id="purge-ai-title" className="text-lg font-bold">
            Purge all AI embeddings and audit traces?
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            This immediately deletes every row owned by your user ID in{" "}
            <code>ai_audit_logs</code> and <code>knowledge_chunks</code>. Your
            financial transactions and budgets will remain intact.
          </p>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              autoFocus
              onClick={() => purgeDialogRef.current?.close()}
              className="cfm-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={handlePurgeAi}
              className="cfm-btn-primary !bg-rose-600"
            >
              {isPending ? "Purging..." : "Yes, Purge AI Data"}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
