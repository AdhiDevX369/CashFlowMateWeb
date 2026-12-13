import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import {
  computeCalendarMonthWindow,
  ensureUserWorkspace,
  getDashboardSnapshot,
} from "@/lib/finance/queries";
import { formatCurrency } from "@/lib/finance/money";
import { getUserAiAuditHistory } from "@/lib/ai/rag-engine";
import { AdvisorClient } from "@/components/workspace/AdvisorClient";

export const metadata = {
  title: "Money chat",
};

export default async function AdvisorPage() {
  const user = await requireAuthenticatedUser();
  if (!user) redirect("/login");

  const profile = await ensureUserWorkspace(user);
  const now = new Date();
  const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const window = computeCalendarMonthWindow(monthKey)!;

  const [history, snapshot] = await Promise.all([
    getUserAiAuditHistory(profile.id),
    getDashboardSnapshot(user, {
      from: window.periodStart,
      to: window.periodEnd,
    }),
  ]);

  const cur = snapshot.profile.preferredCurrency;
  const monthLabel = new Date(`${window.periodStart}T12:00:00Z`).toLocaleString(
    "en",
    { month: "short", year: "numeric", timeZone: "UTC" }
  );

  return (
    <AdvisorClient
      profile={profile}
      initialHistory={history.logs.map((l) => ({
        traceId: l.traceId,
        promptVersion: l.promptVersion,
        modelId: l.modelId,
        queryRedacted: l.queryRedacted,
        piiRedactedCount: l.piiRedactedCount,
        retrievedSources: l.retrievedSources,
        responsePreview: l.responsePreview,
        inputTokens: l.inputTokens,
        outputTokens: l.outputTokens,
        latencyMs: l.latencyMs,
        userFeedback: l.userFeedback,
        createdAt: l.createdAt.toISOString(),
      }))}
      initialNotes={history.notes.map((n) => ({
        id: n.id,
        title: n.title,
        content: n.content,
        sourceType: n.sourceType,
      }))}
      liveMetrics={{
        month: monthLabel,
        monthKey,
        currency: cur,
        income: formatCurrency(
          BigInt(snapshot.summary.totalIncomeMinorStr),
          cur
        ),
        spent: formatCurrency(
          BigInt(snapshot.summary.totalExpenseMinorStr),
          cur
        ),
        net: formatCurrency(BigInt(snapshot.summary.netBalanceMinorStr), cur),
        txCount: snapshot.recentTransactions.length,
      }}
    />
  );
}
