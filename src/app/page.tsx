import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireAuthenticatedUser } from "@/lib/supabase/server";

export default async function LandingPage() {
  const user = await requireAuthenticatedUser();

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg-canvas)]">
      <header className="px-5 sm:px-8 h-16 flex items-center justify-between max-w-6xl w-full mx-auto">
        <Link href="/" className="flex items-center gap-2.5 font-extrabold text-lg tracking-tight">
          <span className="w-8 h-8 rounded-full bg-[var(--accent-red)] text-white grid place-items-center text-xs">
            CF
          </span>
          CashFlowMate
        </Link>

        <div className="flex items-center gap-2">
          {user ? (
            <Link href="/dashboard" className="cfm-btn-primary text-sm">
              Open app
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="cfm-btn-secondary text-sm !border-0 !bg-transparent hover:!bg-[var(--bg-muted)]"
              >
                Sign in
              </Link>
              <Link href="/register" className="cfm-btn-primary text-sm">
                Get started
              </Link>
            </>
          )}
        </div>
      </header>

      <main className="flex-1 flex flex-col">
        <section className="relative flex-1 px-5 sm:px-8 pt-10 pb-16 sm:pt-16 sm:pb-24 max-w-6xl w-full mx-auto">
          <div className="max-w-xl">
            <h1
              id="main-content"
              tabIndex={-1}
              className="text-[2.75rem] sm:text-[3.6rem] font-extrabold tracking-tight leading-[1.02]"
            >
              <span className="text-[var(--accent-red)]">CashFlowMate</span>
              <span className="block mt-2 text-[var(--text-main)] text-[2.1rem] sm:text-[2.65rem] font-bold tracking-tight">
                See your money clearly.
              </span>
            </h1>
            <p className="mt-5 text-[1.05rem] text-[var(--text-muted)] leading-relaxed max-w-md">
              Balances, spend, and savings in one calm board — built for real
              budgets, not spreadsheets.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href={user ? "/dashboard" : "/register"}
                className="cfm-btn-primary !px-6"
              >
                {user ? "Go to dashboard" : "Create account"}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              {!user && (
                <Link href="/login" className="cfm-btn-secondary">
                  I already have one
                </Link>
              )}
            </div>
          </div>

          {/* Product surface — mirrors the live dashboard composition */}
          <div
            className="mt-14 sm:mt-16 grid gap-3 sm:gap-4 lg:grid-cols-[0.85fr_1.4fr] cfm-enter"
            aria-hidden="true"
          >
            <div className="cfm-card-hero p-6 min-h-[220px] flex flex-col justify-between">
              <div>
                <p className="text-white/70 text-sm">Available balance</p>
                <p className="mt-2 text-4xl font-extrabold tracking-tight">LKR 89,642</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {["Send", "Request", "Cards", "Analysis"].map((label) => (
                  <span key={label} className="cfm-btn-ghost pointer-events-none justify-center">
                    {label}
                  </span>
                ))}
              </div>
            </div>

            <div className="cfm-card p-5 sm:p-6 min-h-[220px] flex flex-col">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-3xl font-extrabold tracking-tight">LKR 36,408</p>
                  <div className="mt-2 flex gap-1">
                    {["Sep", "Oct", "Nov"].map((m, i) => (
                      <span
                        key={m}
                        className={`cfm-month-tab ${i === 2 ? "!bg-[var(--bg-muted)] !text-[var(--text-main)]" : ""}`}
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-auto pt-6 h-28 flex items-end gap-1.5">
                {[28, 36, 22, 44, 30, 52, 38, 26, 48, 34, 58, 40, 32, 70, 42, 36, 48, 30, 55, 38].map(
                  (h, i) => (
                    <span
                      key={i}
                      className={`flex-1 rounded-full ${i === 13 ? "bg-[var(--accent-red)]" : "bg-[var(--bg-muted)]"}`}
                      style={{ height: `${h}%` }}
                    />
                  )
                )}
              </div>
            </div>

            <div className="cfm-card p-5 flex items-center gap-4 lg:col-span-1">
              <div className="relative w-20 h-20 shrink-0">
                <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
                  <circle cx="40" cy="40" r="30" fill="none" stroke="var(--bg-muted)" strokeWidth="8" />
                  <circle
                    cx="40"
                    cy="40"
                    r="30"
                    fill="none"
                    stroke="var(--accent-red)"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={`${0.41 * 2 * Math.PI * 30} ${2 * Math.PI * 30}`}
                  />
                </svg>
                <span className="absolute inset-0 grid place-items-center text-sm font-extrabold">
                  41%
                </span>
              </div>
              <div>
                <p className="font-bold text-sm">Savings goal</p>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  LKR 41,604 of 100,000
                </p>
              </div>
            </div>

            <div className="cfm-card p-5 space-y-3">
              <p className="font-bold text-sm">Today</p>
              <div className="flex items-center justify-between text-sm">
                <span>Coffee &amp; market</span>
                <span className="font-bold text-[var(--negative)]">−LKR 4,250</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>Salary</span>
                <span className="font-bold text-[var(--positive)]">+LKR 180,000</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="px-5 sm:px-8 py-6 text-center text-xs text-[var(--text-soft)]">
        Personal finance tooling — not investment or tax advice.
      </footer>
    </div>
  );
}
