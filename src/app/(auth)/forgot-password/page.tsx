"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Mail, ArrowLeft, AlertCircle, CheckCircle2 } from "lucide-react";
import {
  requestPasswordResetAction,
  type AuthActionState,
} from "@/app/actions/auth";
import { ThemeToggle } from "@/components/ThemeToggle";

const initialState: AuthActionState = {};

export default function ForgotPasswordPage() {
  const [state, formAction, isPending] = useActionState(
    requestPasswordResetAction,
    initialState
  );

  return (
    <div className="min-h-dvh flex flex-col justify-between p-4 sm:p-6">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <Link
          href="/login"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Sign in
        </Link>
        <ThemeToggle />
      </header>

      <main className="w-full max-w-md mx-auto my-8">
        <div className="cfm-card p-7 sm:p-8 shadow-lg space-y-6">
          <div className="space-y-1.5 text-center">
            <h1
              id="main-content"
              tabIndex={-1}
              className="text-2xl font-extrabold"
            >
              Reset your password
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              Enter your registered email to receive a secure recovery link.
            </p>
          </div>

          <form action={formAction} className="space-y-4">
            {state.error && (
              <div
                role="alert"
                className="p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex items-start gap-2.5"
              >
                <AlertCircle
                  className="w-4 h-4 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{state.error}</span>
              </div>
            )}

            {state.success && (
              <div
                role="status"
                aria-live="polite"
                className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 text-sm flex items-start gap-2.5"
              >
                <CheckCircle2
                  className="w-4 h-4 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{state.success}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="forgot-email"
                className="block text-sm font-semibold"
              >
                Email address <span aria-hidden="true">*</span>
              </label>
              <input
                id="forgot-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                className="cfm-input"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="cfm-btn-primary w-full"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              {isPending ? "Sending link..." : "Send Recovery Link"}
            </button>
          </form>
        </div>
      </main>

      <footer className="text-center text-xs text-[var(--text-muted)]">
        CashFlowMate Security
      </footer>
    </div>
  );
}
