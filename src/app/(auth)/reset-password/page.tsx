"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff, KeyRound, AlertCircle } from "lucide-react";
import { updatePasswordAction, type AuthActionState } from "@/app/actions/auth";
import { ThemeToggle } from "@/components/ThemeToggle";

const initialState: AuthActionState = {};

export default function ResetPasswordPage() {
  const [state, formAction, isPending] = useActionState(
    updatePasswordAction,
    initialState
  );
  const [showPwd, setShowPwd] = useState(false);

  return (
    <div className="min-h-dvh flex flex-col justify-between p-4 sm:p-6">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-end">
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
              Choose a new password
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              Must be at least 8 characters.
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

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="new-pwd"
                  className="block text-sm font-semibold"
                >
                  New password <span aria-hidden="true">*</span>
                </label>
                <button
                  type="button"
                  aria-pressed={showPwd}
                  onClick={() => setShowPwd((p) => !p)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand)]"
                >
                  {showPwd ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> Hide
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" /> Show
                    </>
                  )}
                </button>
              </div>
              <input
                id="new-pwd"
                name="password"
                type={showPwd ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                className="cfm-input"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="confirm-new-pwd"
                className="block text-sm font-semibold"
              >
                Confirm new password <span aria-hidden="true">*</span>
              </label>
              <input
                id="confirm-new-pwd"
                name="confirmPassword"
                type={showPwd ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                className="cfm-input"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="cfm-btn-primary w-full"
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              {isPending ? "Updating..." : "Save New Password"}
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
