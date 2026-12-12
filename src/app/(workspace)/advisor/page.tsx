import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import { ensureUserWorkspace } from "@/lib/finance/queries";
import { getUserAiAuditHistory } from "@/lib/ai/rag-engine";
import { AdvisorClient } from "@/components/workspace/AdvisorClient";

export const metadata = {
  title: "Ethical AI Advisor (RAG)",
};

export default async function AdvisorPage() {
  const user = await requireAuthenticatedUser();
  if (!user) redirect("/login");

  const profile = await ensureUserWorkspace(user);
  const { logs, notes } = await getUserAiAuditHistory(profile.id);

  return (
    <AdvisorClient
      profile={profile}
      initialHistory={logs.map((l) => ({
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
      initialNotes={notes.map((n) => ({
        id: n.id,
        title: n.title,
        content: n.content,
        sourceType: n.sourceType,
      }))}
    />
  );
}
