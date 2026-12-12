import Link from "next/link";
import {
  ShieldCheck,
  Sparkles,
  TrendingUp,
  FileSpreadsheet,
  Lock,
  ArrowRight,
  CheckCircle2,
  Database,
  Activity,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { requireAuthenticatedUser } from "@/lib/supabase/server";

export default async function LandingPage() {
  const user = await requireAuthenticatedUser();

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[var(--bg-canvas)]/85 border-b border-[var(--border-subtle)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 font-bold text-lg">
            <span className="w-9 h-9 rounded-xl bg-[#2b7563] text-white grid place-items-center font-extrabold tracking-tight">
              CF
            </span>
            <span>
              CashFlow<span className="text-[var(--brand)]">Mate</span>
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--text-muted)]">
            <a href="#features" className="hover:text-[var(--text-main)]">
              Features
            </a>
            <a href="#security" className="hover:text-[var(--text-main)]">
              Security &amp; RLS
            </a>
            <a href="#ethical-ai" className="hover:text-[var(--text-main)]">
              Ethical Small RAG
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            {user ? (
              <Link href="/dashboard" className="cfm-btn-primary text-sm">
                Open Dashboard
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link href="/login" className="cfm-btn-secondary text-sm">
                  Sign in
                </Link>
                <Link href="/register" className="cfm-btn-primary text-sm">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/12 text-[var(--brand)] border border-emerald-500/25">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              CashFlowMate v2 · Supabase pgvector · Gemini 3.5 Flash RAG
            </div>

            <h1
              id="main-content"
              tabIndex={-1}
              className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1]"
            >
              Master your cash flow with{" "}
              <span className="text-[var(--brand)]">precision math</span> &amp;{" "}
              <span className="text-[var(--brand)]">traceable AI</span>.
            </h1>

            <p className="text-lg text-[var(--text-muted)] max-w-2xl">
              Track every rupee or dollar across personal, work, and charitable
              budgets without floating-point errors. Powered by row-level
              isolated PostgreSQL, instant prefix-sum burn analytics, and a
              privacy-first AI financial advisor that proves every answer.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                href={user ? "/dashboard" : "/register"}
                className="cfm-btn-primary text-base !px-6 !py-3"
              >
                {user ? "Go to Your Workspace" : "Create Free Workspace"}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                href={user ? "/advisor" : "/login"}
                className="cfm-btn-secondary text-base !px-6 !py-3"
              >
                {user ? "Launch AI Advisor" : "Sign in to Existing Account"}
              </Link>
            </div>

            <ul className="grid sm:grid-cols-3 gap-3 pt-4 text-sm text-[var(--text-muted)]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                Zero-drift BigInt currency math
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                PostgreSQL Row-Level Security
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                PII-scrubbed AI audit traces
              </li>
            </ul>
          </div>

          {/* Interactive Live Preview Card */}
          <div className="lg:col-span-5">
            <div className="cfm-card p-6 shadow-xl space-y-5 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Monthly Cycle Overview
                  </p>
                  <p className="text-2xl font-extrabold mt-0.5">
                    LKR 350,000.00
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                  60.4% Utilized · Healthy
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[var(--bg-muted)]">
                  <p className="text-xs text-[var(--text-muted)]">Verified Income</p>
                  <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                    +LKR 500,000
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--bg-muted)]">
                  <p className="text-xs text-[var(--text-muted)]">7-Day Burn Rate</p>
                  <p className="text-lg font-bold">LKR 6,850/day</p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex justify-between text-xs font-medium">
                  <span>Groceries &amp; Dining Cap</span>
                  <span className="text-amber-600 dark:text-amber-400">85% (Alert &ge; 80%)</span>
                </div>
                <div className="h-2.5 rounded-full bg-[var(--bg-muted)] overflow-hidden">
                  <div className="h-full w-[85%] rounded-full bg-amber-500" />
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/8 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--brand)]">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Ethical Small RAG Insight
                  </span>
                  <span className="font-mono text-[11px] opacity-80">
                    trace #9f2c · RRF 0.032
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Based on your verified cycle [S1] and the 80% Early Alert Rule
                  [S3], pausing discretionary dining for 6 days keeps your 28%
                  net savings target intact.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Pillars */}
        <section
          id="features"
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-3xl font-bold tracking-tight">
                Engineered for dynamic real-world finance
              </h2>
              <p className="text-[var(--text-muted)]">
                Every category, currency, tax deduction, budget threshold, and
                report window adapts dynamically to your workflow.
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                {
                  icon: TrendingUp,
                  title: "Prefix-Sum & Anomaly DSA",
                  desc: "O(1) date-range burn-rate velocity, Bounded Min-Heap Top-K budget risk ranking, and sliding-window Z-score spending spike alerts.",
                },
                {
                  icon: Database,
                  title: "Keyset-Paginated Postgres",
                  desc: "Composite B-Tree cursor pagination over minor-unit BIGINT ledgers ensures instant navigation with zero floating-point rounding bugs.",
                },
                {
                  icon: FileSpreadsheet,
                  title: "Dynamic Vector PDF & CSV Reports",
                  desc: "Generate crisp invoice-grade financial statements for any date range with automatic tax reserves, pending commitments, and 1-click CSV export.",
                },
                {
                  icon: Lock,
                  title: "Supabase RLS Tenant Isolation",
                  desc: "Every table enforces PostgreSQL Row-Level Security (auth.uid() = user_id), hardened SSR cookies, CSP headers, and idempotency keys.",
                },
                {
                  icon: Sparkles,
                  title: "Hybrid RRF Small RAG",
                  desc: "Fuses pgvector HNSW cosine embeddings with PostgreSQL GIN full-text search via Reciprocal Rank Fusion, powered by Gemini 3.5 Flash on OpenRouter.",
                },
                {
                  icon: ShieldCheck,
                  title: "AI Traceability & Ethics",
                  desc: "Automatic PII scrubbing before API transit, immutable trace IDs, retrieved source provenance scores, explicit consent opt-in, and 1-click data erasure.",
                },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <article
                    key={feat.title}
                    className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-3"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-[var(--brand)] grid place-items-center">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <h3 className="text-lg font-bold">{feat.title}</h3>
                    <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                      {feat.desc}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Security & Ethical AI callout */}
        <section
          id="ethical-ai"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid md:grid-cols-2 gap-8"
        >
          <div id="security" className="cfm-card p-7 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--brand)]">
              <Lock className="w-4 h-4" aria-hidden="true" />
              Defense-in-Depth Architecture
            </div>
            <h2 className="text-2xl font-bold">Zero-Trust Financial Storage</h2>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              Unlike client-side NoSQL buckets, CashFlowMate v2 validates every
              mutation on the server via Zod, isolates tenants at the PostgreSQL
              kernel with Row-Level Security, enforces Fetch Metadata cross-site
              guards, and clears browser storage on sign-out via{" "}
              <code className="text-xs px-1.5 py-0.5 rounded bg-[var(--bg-muted)]">
                Clear-Site-Data
              </code>
              .
            </p>
          </div>

          <div className="cfm-card p-7 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--brand)]">
              <Activity className="w-4 h-4" aria-hidden="true" />
              Responsible Financial AI
            </div>
            <h2 className="text-2xl font-bold">
              LLMs Explain — Deterministic Code Calculates
            </h2>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              Language models never compute your balances. Exact figures are
              calculated in TypeScript/SQL using integer minor units, PII is
              redacted locally, and every AI response includes an inspectable{" "}
              <strong>Trace Drawer</strong> revealing retrieved sources, token
              counts, latency, and RRF scores.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-subtle)] py-8 text-center text-sm text-[var(--text-muted)]">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>
            &copy; {new Date().getFullYear()} CashFlowMate v2. Open-source
            personal finance &amp; ethical AI platform.
          </p>
          <p className="text-xs">
            Educational cash-flow analytics only — not licensed investment or
            tax advice.
          </p>
        </div>
      </footer>
    </div>
  );
}
