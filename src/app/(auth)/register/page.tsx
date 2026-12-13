"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import {
  Eye,
  EyeOff,
  UserPlus,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { signUpAction, type AuthActionState } from "@/app/actions/auth";
import { ThemeToggle } from "@/components/ThemeToggle";

const initialState: AuthActionState = {};

export default function RegisterPage() {
  const [state, formAction, isPending] = useActionState(
    signUpAction,
    initialState
  );
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="min-h-dvh flex flex-col justify-between p-4 sm:p-6">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Home
        </Link>
        <ThemeToggle />
      </header>

      <main className="w-full max-w-md mx-auto my-8">
        <div className="cfm-card p-7 sm:p-8 shadow-lg space-y-6">
          <div className="space-y-1.5 text-center">
            <div className="w-11 h-11 rounded-full bg-[var(--accent-red)] text-white font-extrabold text-lg grid place-items-center mx-auto mb-3 shadow-md">
              CF
            </div>
            <h1
              id="main-content"
              tabIndex={-1}
              className="text-2xl font-extrabold"
            >
              <span id="register-heading">Create your workspace</span>
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              Automatic default categories &amp; private RLS ledger included
            </p>
          </div>

          <form
            action={formAction}
            className="space-y-4"
            aria-labelledby="register-heading"
          >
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
                htmlFor="reg-displayName"
                className="block text-sm font-semibold"
              >
                Full name <span aria-hidden="true">*</span>
              </label>
              <input
                id="reg-displayName"
                name="displayName"
                type="text"
                required
                maxLength={80}
                autoComplete="name"
                enterKeyHint="next"
                placeholder="Adithya Bandara"
                className="cfm-input"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reg-email"
                className="block text-sm font-semibold"
              >
                Email address <span aria-hidden="true">*</span>
              </label>
              <input
                id="reg-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                placeholder="you@example.com"
                className="cfm-input"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="reg-password"
                  className="block text-sm font-semibold"
                >
                  Password <span aria-hidden="true">*</span>
                </label>
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Hide passwords" : "Show passwords"}
                  onClick={() => setShowPassword((p) => !p)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand)] hover:underline"
                >
                  {showPassword ? (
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
              <p id="reg-pwd-hint" className="text-xs text-[var(--text-muted)]">
                At least 8 characters.
              </p>
              <input
                id="reg-password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                aria-describedby="reg-pwd-hint"
                autoComplete="new-password"
                enterKeyHint="next"
                className="cfm-input"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reg-confirm"
                className="block text-sm font-semibold"
              >
                Confirm password <span aria-hidden="true">*</span>
              </label>
              <input
                id="reg-confirm"
                name="confirmPassword"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                enterKeyHint="done"
                className="cfm-input"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="cfm-btn-primary w-full mt-2"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              {isPending ? "Creating workspace..." : "Create Account"}
            </button>
          </form>

          <p className="text-center text-sm text-[var(--text-muted)]">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-semibold text-[var(--brand)] hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </main>

      <footer className="text-center text-xs text-[var(--text-muted)]">
        AI features remain strictly disabled until you explicitly opt in.
      </footer>
    </div>
  );
}
