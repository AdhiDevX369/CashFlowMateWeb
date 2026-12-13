"use client";

import { useState, useTransition } from "react";
import {
  Sparkles,
  Send,
  ShieldCheck,
  Eye,
  ThumbsUp,
  ThumbsDown,
  BookOpen,
  Plus,
  Trash2,
  AlertCircle,
  Lock,
} from "lucide-react";
import type { UserWorkspaceProfile } from "@/lib/finance/queries";
import type { RetrievedSourceMeta } from "@/lib/db/schema";
import type { AdvisorTurnResponse } from "@/lib/ai/rag-engine";
import {
  updateProfileSettingsAction,
  addFinancialKnowledgeNoteAction,
  deleteKnowledgeNoteAction,
  submitAiFeedbackAction,
} from "@/app/actions/finance";

interface AuditHistoryItem {
  traceId: string;
  promptVersion: string;
  modelId: string;
  queryRedacted: string;
  piiRedactedCount: number;
  retrievedSources: RetrievedSourceMeta[];
  responsePreview: string | null;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  userFeedback: "helpful" | "unhelpful" | null;
  createdAt: string;
}

interface KnowledgeNoteItem {
  id: string;
  title: string;
  content: string;
  sourceType: string;
}

const SUGGESTED_PROMPTS = [
  "Analyze my current cycle spending against the 50/30/20 rule.",
  "What is my 7-day burn rate and am I at risk of exceeding any budget caps?",
  "How should I separate my work expenses, tax reserve, and emergency fund?",
];

export function AdvisorClient({
  profile,
  initialHistory,
  initialNotes,
}: {
  profile: UserWorkspaceProfile;
  initialHistory: AuditHistoryItem[];
  initialNotes: KnowledgeNoteItem[];
}) {
  const [consentEnabled, setConsentEnabled] = useState(
    profile.aiConsentEnabled
  );
  const [question, setQuestion] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<AdvisorTurnResponse[]>([]);
  const [openTraces, setOpenTraces] = useState<Record<string, boolean>>({});
  const [feedbackMap, setFeedbackMap] = useState<
    Record<string, "helpful" | "unhelpful">
  >({});

  // Custom RAG Note form
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [isMutating, startTransition] = useTransition();

  const handleEnableConsent = () => {
    setError(null);
    startTransition(async () => {
      const res = await updateProfileSettingsAction({
        displayName: profile.displayName,
        preferredCurrency: profile.preferredCurrency,
        billingCycleDay: profile.billingCycleDay,
        taxRatePct: profile.taxRateBps / 100,
        aiConsentEnabled: true,
      });
      if (res.ok) {
        setConsentEnabled(true);
      } else {
        setError(res.error || "Could not update consent.");
      }
    });
  };

  const submitQuestion = async (textToAsk?: string) => {
    const q = (textToAsk ?? question).trim();
    if (!q || isAsking) return;

    setIsAsking(true);
    setError(null);
    if (!textToAsk) setQuestion("");

    try {
      const res = await fetch("/api/ai/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });

      const data = (await res.json()) as AdvisorTurnResponse & {
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Failed to generate advisor response.");
        return;
      }

      setTurns((prev) => [data, ...prev]);
      setOpenTraces((prev) => ({ ...prev, [data.traceId]: true }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Network error contacting advisor."
      );
    } finally {
      setIsAsking(false);
    }
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await addFinancialKnowledgeNoteAction({
        title: noteTitle,
        content: noteBody,
      });
      if (!res.ok) {
        setError(res.error || "Could not save note.");
        return;
      }
      setNoteTitle("");
      setNoteBody("");
    });
  };

  const handleFeedback = (
    traceId: string,
    val: "helpful" | "unhelpful"
  ) => {
    setFeedbackMap((prev) => ({ ...prev, [traceId]: val }));
    startTransition(async () => {
      await submitAiFeedbackAction(traceId, val);
    });
  };

  const customUserNotes = initialNotes.filter(
    (n) => n.sourceType === "user_note"
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1
            id="main-content"
            tabIndex={-1}
            className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5"
          >
            <Sparkles className="w-7 h-7 text-[var(--brand)]" aria-hidden="true" />
            Ethical Small-RAG Financial Advisor
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Powered by OpenRouter (<code>google/gemini-3.5-flash</code>) +
            Supabase <code>pgvector</code> Hybrid RRF + Deterministic Math
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--accent-yellow)]/25 text-[#1a1a1a] border border-[var(--accent-yellow)]/40">
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          PII Redaction &amp; Trace Logging Active
        </span>
      </div>

      {/* Explicit Ethical AI Consent Banner */}
      {!consentEnabled && (
        <section className="cfm-card p-6 border-amber-500/40 bg-amber-500/8 space-y-4">
          <div className="flex items-start gap-3">
            <Lock
              className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold">
                Explicit Ethical AI Opt-In Required
              </h2>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Before sending any financial context to OpenRouter (
                <code>google/gemini-3.5-flash</code>), CashFlowMate enforces
                four safeguards: (1) local regex PII scrubbing of emails, phone
                numbers, NICs, and card/account digits; (2) deterministic BigInt
                server calculations so the model never guesses arithmetic; (3)
                immutable trace IDs &amp; RRF citation logs; and (4) 1-click
                permanent erasure of all embeddings and audit logs in Settings.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isMutating}
            onClick={handleEnableConsent}
            className="cfm-btn-primary text-sm"
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            {isMutating
              ? "Enabling..."
              : "I Understand — Enable Ethical AI Advisor"}
          </button>
        </section>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Main RAG Q&A Column */}
        <div className="lg:col-span-8 space-y-5">
          <section className="cfm-card p-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={!consentEnabled || isAsking}
                  onClick={() => submitQuestion(prompt)}
                  className="text-left text-xs px-3 py-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] hover:border-[var(--brand)] disabled:opacity-50 transition cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-sm flex items-start gap-2.5"
              >
                <AlertCircle
                  className="w-4 h-4 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitQuestion();
              }}
              className="space-y-3"
            >
              <label htmlFor="rag-question" className="block text-sm font-bold">
                Ask about your budget, burn rate, savings goals, or tax reserves
              </label>
              <textarea
                id="rag-question"
                rows={3}
                maxLength={1000}
                disabled={!consentEnabled || isAsking}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  // Modern Web Guidance Forms §7: IME-safe Enter submission
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    submitQuestion();
                  }
                }}
                placeholder={
                  consentEnabled
                    ? "e.g. How can I cut my monthly burn rate by 15% without affecting essential housing and work expenses?"
                    : "Enable Ethical AI Consent above to start asking questions..."
                }
                className="cfm-input"
              />

              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] text-[var(--text-muted)]">
                  Educational cash-flow insights only · Press Enter to send,
                  Shift+Enter for new line
                </p>
                <button
                  type="submit"
                  disabled={!consentEnabled || isAsking || question.trim().length < 3}
                  className="cfm-btn-primary text-sm"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  {isAsking ? "Retrieving & Reasoning..." : "Ask Gemini 3.5"}
                </button>
              </div>
            </form>
          </section>

          {/* Live Session Responses with Traceability Drawer */}
          {turns.map((turn) => {
            const traceOpen = Boolean(openTraces[turn.traceId]);
            const fb = feedbackMap[turn.traceId];
            return (
              <article key={turn.traceId} className="cfm-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--brand)]">
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>Grounded Response · {turn.modelUsed}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-expanded={traceOpen}
                      onClick={() =>
                        setOpenTraces((p) => ({
                          ...p,
                          [turn.traceId]: !traceOpen,
                        }))
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-mono px-2.5 py-1 rounded-lg bg-[var(--bg-muted)] hover:border-[var(--brand)] border border-[var(--border-subtle)]"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      Trace #{turn.traceId.slice(0, 8)}
                    </button>
                  </div>
                </div>

                <div className="text-sm leading-relaxed whitespace-pre-wrap">
                  {turn.answer}
                </div>

                {traceOpen && (
                  <div className="p-4 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-subtle)] space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                      <span>trace_id: {turn.traceId}</span>
                      <span>
                        prompt: {turn.promptVersion} · {turn.latencyMs}ms ·
                        tokens: {turn.inputTokens} in / {turn.outputTokens} out
                      </span>
                    </div>

                    <p className="text-[var(--text-muted)]">
                      PII Scrubbed:{" "}
                      <strong>{turn.piiRedactedCount} token(s)</strong>
                      {turn.piiTypes.length > 0
                        ? ` (${turn.piiTypes.join(", ")})`
                        : " (clean query)"}
                    </p>

                    <div className="space-y-1.5">
                      <p className="font-semibold">
                        Retrieved Hybrid RRF Knowledge Sources:
                      </p>
                      <ul className="space-y-1" role="list">
                        {turn.sources.map((src, i) => (
                          <li
                            key={src.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)]"
                          >
                            <span>
                              <strong>[S{i + 1}]</strong> {src.title}{" "}
                              <span className="text-[var(--text-muted)]">
                                ({src.sourceType})
                              </span>
                            </span>
                            <span className="font-mono text-[11px] text-[var(--brand)]">
                              RRF={src.rrfScore}
                              {src.vectorScore !== null
                                ? ` · cos=${src.vectorScore}`
                                : ""}
                              {src.ftsRank !== null
                                ? ` · fts=${src.ftsRank}`
                                : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 text-xs text-[var(--text-muted)]">
                  <span>
                    Educational guidance only — verify major financial decisions
                    independently.
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span>Helpful?</span>
                    <button
                      type="button"
                      aria-label="Mark response helpful"
                      aria-pressed={fb === "helpful"}
                      onClick={() => handleFeedback(turn.traceId, "helpful")}
                      className={`p-1.5 rounded-lg border ${
                        fb === "helpful"
                          ? "border-emerald-500 text-emerald-600 bg-emerald-500/10"
                          : "border-[var(--border-subtle)]"
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Mark response unhelpful"
                      aria-pressed={fb === "unhelpful"}
                      onClick={() => handleFeedback(turn.traceId, "unhelpful")}
                      className={`p-1.5 rounded-lg border ${
                        fb === "unhelpful"
                          ? "border-rose-500 text-rose-600 bg-rose-500/10"
                          : "border-[var(--border-subtle)]"
                      }`}
                    >
                      <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}

          {/* Recent Persisted Audit Trail */}
          {initialHistory.length > 0 && (
            <section className="cfm-card p-5 space-y-3">
              <h2 className="text-base font-bold">
                Recent Immutable AI Audit Logs ({initialHistory.length})
              </h2>
              <ul className="space-y-2.5 text-xs" role="list">
                {initialHistory.slice(0, 6).map((log) => (
                  <li
                    key={log.traceId}
                    className="p-3 rounded-xl bg-[var(--bg-muted)] space-y-1"
                  >
                    <div className="flex flex-wrap justify-between gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                      <span>
                        #{log.traceId.slice(0, 8)} · {log.modelId}
                      </span>
                      <span>
                        {log.latencyMs}ms · PII scrubbed: {log.piiRedactedCount}
                      </span>
                    </div>
                    <p className="font-semibold">Q: {log.queryRedacted}</p>
                    {log.responsePreview && (
                      <p className="text-[var(--text-muted)] line-clamp-2">
                        {log.responsePreview}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Right Column: Private RAG Memory & Financial Goals */}
        <aside className="lg:col-span-4 cfm-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen
              className="w-5 h-5 text-[var(--brand)]"
              aria-hidden="true"
            />
            <h2 id="rag-notes-heading" className="text-base font-bold">
              Private RAG Goals &amp; Notes
            </h2>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Add custom savings targets, debt payoff rules, or tax notes. They
            are PII-scrubbed, hashed with SHA-256, embedded into your isolated{" "}
            <code>pgvector</code> store, and cited during advisor answers.
          </p>

          <form
            onSubmit={handleAddNote}
            aria-labelledby="rag-notes-heading"
            className="space-y-3"
          >
            <div className="space-y-1">
              <label htmlFor="note-title" className="block text-xs font-semibold">
                Goal / Rule Title <span aria-hidden="true">*</span>
              </label>
              <input
                id="note-title"
                type="text"
                required
                minLength={3}
                maxLength={100}
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="e.g. 2027 Emergency Reserve Target"
                className="cfm-input text-sm !min-h-[40px]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="note-body" className="block text-xs font-semibold">
                Context Details <span aria-hidden="true">*</span>
              </label>
              <textarea
                id="note-body"
                rows={3}
                required
                minLength={10}
                maxLength={1500}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Maintain 6 months of housing and grocery expenses before upgrading hardware..."
                className="cfm-input text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={isMutating}
              className="cfm-btn-secondary w-full text-sm"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Index into Private RAG
            </button>
          </form>

          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Indexed Custom Notes ({customUserNotes.length})
            </p>
            {customUserNotes.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No custom financial notes indexed yet. (5 curated global finance
                guides + your live monthly cycle summary are indexed
                automatically).
              </p>
            ) : (
              <ul className="space-y-2" role="list">
                {customUserNotes.map((n) => (
                  <li
                    key={n.id}
                    className="p-2.5 rounded-xl bg-[var(--bg-muted)] text-xs space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold">{n.title}</span>
                      <button
                        type="button"
                        aria-label={`Delete note ${n.title}`}
                        onClick={() =>
                          startTransition(async () => {
                            await deleteKnowledgeNoteAction(n.id);
                          })
                        }
                        className="text-[var(--text-muted)] hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="text-[var(--text-muted)] line-clamp-3">
                      {n.content}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
