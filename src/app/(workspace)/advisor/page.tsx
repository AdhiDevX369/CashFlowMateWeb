import Link from "next/link";
import { redirect } from "next/navigation";
import { MessageCircle, Sparkles } from "lucide-react";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import {
  computeCalendarMonthWindow,
  ensureUserWorkspace,
  getDashboardSnapshot,
} from "@/lib/finance/queries";
import { formatCurrency } from "@/lib/finance/money";

export const metadata = {
  title: "Cash bot",
};

export default async function AdvisorPage() {
  const user = await requireAuthenticatedUser();
  if (!user) redirect("/login");

  const profile = await ensureUserWorkspace(user);
  const now = new Date();
  const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const window = computeCalendarMonthWindow(monthKey)!;
  const snapshot = await getDashboardSnapshot(user, {
    from: window.periodStart,
    to: window.periodEnd,
  });
  const cur = snapshot.profile.preferredCurrency;
  const spent = formatCurrency(
    BigInt(snapshot.summary.totalExpenseMinorStr),
    cur
  );

  return (
    <div className="max-w-lg space-y-5 cfm-enter">
      <div className="flex items-center gap-3">
        <span className="w-11 h-11 rounded-2xl bg-[var(--accent-yellow)] text-[#171717] grid place-items-center">
          <Sparkles className="w-5 h-5" aria-hidden="true" />
        </span>
        <div>
          <h1
            id="main-content"
            tabIndex={-1}
            className="text-2xl font-extrabold tracking-tight"
          >
            Cash bot
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Reads your live ledger (DB) while you browse the app.
          </p>
        </div>
      </div>

      <section className="cfm-card p-5 space-y-3">
        <p className="text-sm leading-relaxed text-[var(--text-muted)]">
          Use the small chat bubble at the bottom-right on any page. It loads
          this month&apos;s spending from your database — categories, top
          expenses, and subscriptions — then answers in short chat style.
        </p>
        <p className="text-sm font-semibold">
          This month spent: {spent}
          {!profile.aiConsentEnabled ? " · enable the bot in the bubble first" : ""}
        </p>
        <Link href="/dashboard" className="cfm-btn-primary text-sm inline-flex">
          <MessageCircle className="w-4 h-4" aria-hidden="true" />
          Back to Home &amp; open the bubble
        </Link>
      </section>
    </div>
  );
}
