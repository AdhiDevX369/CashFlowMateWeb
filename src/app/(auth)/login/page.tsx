"use client";

import { useActionState, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock, ArrowLeft, AlertCircle } from "lucide-react";
import { signInAction, type AuthActionState } from "@/app/actions/auth";
import { ThemeToggle } from "@/components/ThemeToggle";

const initialState: AuthActionState = {};

function LoginFormInner() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/dashboard";
  const callbackErr = searchParams.get("error");
  const [state, formAction, isPending] = useActionState(
    signInAction,
    initialState
  );
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={formAction} className="space-y-5" aria-labelledby="login-heading">
      <input type="hidden" name="next" value={nextPath} />

      {(state.error || callbackErr) && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {state.error ||
              "Authentication callback could not complete. Please sign in with your email and password."}
          </span>
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="login-email" className="block text-sm font-semibold">
          Email address <span aria-hidden="true">*</span>
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          required
          autoComplete="username"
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
            htmlFor="login-password"
            className="block text-sm font-semibold"
          >
            Password <span aria-hidden="true">*</span>
          </label>
          <button
            type="button"
            aria-pressed={showPassword}
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((prev) => !prev)}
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
        <input
          id="login-password"
          name="password"
          type={showPassword ? "text" : "password"}
          required
          minLength={6}
          autoComplete="current-password"
          enterKeyHint="done"
          className="cfm-input"
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="cfm-btn-primary w-full"
      >
        <Lock className="w-4 h-4" aria-hidden="true" />
        {isPending ? "Signing in..." : "Sign in to CashFlowMate"}
      </button>

      <div className="text-right">
        <Link
          href="/forgot-password"
          className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--brand)] hover:underline"
        >
          Forgot your password?
        </Link>
      </div>
    </form>
  );
}

export default function LoginPage() {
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
            <div className="w-11 h-11 rounded-xl bg-[#2b7563] text-white font-extrabold text-lg grid place-items-center mx-auto mb-3">
              CF
            </div>
            <h1 id="main-content" tabIndex={-1} className="text-2xl font-extrabold">
              <span id="login-heading">Welcome back</span>
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              Sign in to your row-level isolated CashFlowMate workspace
            </p>
          </div>

          <Suspense fallback={<div className="h-56 animate-pulse rounded-xl bg-[var(--bg-muted)]" />}>
            <LoginFormInner />
          </Suspense>

          <p className="text-center text-sm text-[var(--text-muted)]">
            Don&apos;t have an account yet?{" "}
            <Link
              href="/register"
              className="font-semibold text-[var(--brand)] hover:underline"
            >
              Create an account
            </Link>
          </p>
        </div>
      </main>

      <footer className="text-center text-xs text-[var(--text-muted)]">
        Protected by Supabase SSR HttpOnly sessions &amp; PostgreSQL RLS
      </footer>
    </div>
  );
}
