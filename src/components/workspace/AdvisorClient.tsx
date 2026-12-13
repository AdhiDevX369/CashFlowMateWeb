"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  Sparkles,
  Send,
  AlertCircle,
  Lock,
  ChevronDown,
  ThumbsUp,
  ThumbsDown,
  Plus,
  Trash2,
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

const QUICK_ASKS = [
  "Am I overspending this month?",
  "Where can I save money?",
  "How is my budget looking?",
];

type ChatBubble =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; turn: AdvisorTurnResponse };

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
  const [bubbles, setBubbles] = useState<ChatBubble[]>([]);
  const [feedbackMap, setFeedbackMap] = useState<
    Record<string, "helpful" | "unhelpful">
  >({});
  const [showNotes, setShowNotes] = useState(false);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [isMutating, startTransition] = useTransition();
  const scrollerRef = useRef<HTMLDivElement>(null);

  const customUserNotes = initialNotes.filter((n) => n.sourceType === "user_note");

  useEffect(() => {
    scrollerRef.current?.scrollTo({
      top: scrollerRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [bubbles, isAsking]);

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
      if (res.ok) setConsentEnabled(true);
      else setError(res.error || "Could not enable advisor.");
    });
  };

  const submitQuestion = async (textToAsk?: string) => {
    const q = (textToAsk ?? question).trim();
    if (!q || isAsking || !consentEnabled) return;

    const userId = `u-${Date.now()}`;
    setBubbles((prev) => [...prev, { id: userId, role: "user", text: q }]);
    setIsAsking(true);
    setError(null);
    if (!textToAsk) setQuestion("");

    try {
      const res = await fetch("/api/ai/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = (await res.json()) as AdvisorTurnResponse & { error?: string };
      if (!res.ok) {
        setError(data.error || "Advisor could not answer right now.");
        return;
      }
      setBubbles((prev) => [
        ...prev,
        { id: data.traceId, role: "assistant", turn: data },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-4 min-h-[70dvh]">
      <div>
        <h1
          id="main-content"
          tabIndex={-1}
          className="text-[1.65rem] font-extrabold tracking-tight flex items-center gap-2"
        >
          <span className="w-9 h-9 rounded-xl bg-[var(--accent-yellow)] text-[#171717] grid place-items-center">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </span>
          Ask advisor
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Plain answers about your spending and budgets.
        </p>
      </div>

      {!consentEnabled ? (
        <section className="cfm-card p-6 space-y-4">
          <div className="flex gap-3">
            <Lock className="w-5 h-5 text-[var(--accent-red)] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-bold">Turn on the advisor</h2>
              <p className="text-sm text-[var(--text-muted)] mt-1 leading-relaxed">
                We scrub personal details before sending a question, and you can
                erase AI history anytime in Profile.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isMutating}
            onClick={handleEnableConsent}
            className="cfm-btn-primary"
          >
            {isMutating ? "Enabling…" : "Enable advisor"}
          </button>
          {error && (
            <p role="alert" className="text-sm text-[var(--negative)]">
              {error}
            </p>
          )}
        </section>
      ) : (
        <>
          <div className="cfm-card flex-1 flex flex-col min-h-[28rem] overflow-hidden">
            <div
              ref={scrollerRef}
              className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3"
            >
              {bubbles.length === 0 && !isAsking && (
                <div className="h-full min-h-[14rem] grid place-items-center text-center px-4">
                  <div className="space-y-4 max-w-sm">
                    <p className="text-sm text-[var(--text-muted)]">
                      Try one of these, or type your own question below.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {QUICK_ASKS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => submitQuestion(q)}
                          className="text-sm px-3.5 py-2 rounded-full bg-[var(--bg-chip)] hover:bg-[var(--bg-muted)] transition"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {bubbles.map((b) =>
                b.role === "user" ? (
                  <div key={b.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-[1.25rem] rounded-br-md bg-[var(--sidebar-bg)] text-white px-4 py-2.5 text-sm leading-relaxed">
                      {b.text}
                    </div>
                  </div>
                ) : (
                  <div key={b.id} className="flex justify-start">
                    <div className="max-w-[90%] space-y-2">
                      <div className="rounded-[1.25rem] rounded-bl-md bg-[var(--bg-chip)] px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
                        {b.turn.answer}
                      </div>
                      <div className="flex items-center gap-1.5 pl-1">
                        <button
                          type="button"
                          aria-label="Helpful"
                          onClick={() => {
                            setFeedbackMap((p) => ({
                              ...p,
                              [b.turn.traceId]: "helpful",
                            }));
                            startTransition(() => {
                              void submitAiFeedbackAction(
                                b.turn.traceId,
                                "helpful"
                              );
                            });
                          }}
                          className={`p-1.5 rounded-full ${
                            feedbackMap[b.turn.traceId] === "helpful"
                              ? "text-[var(--positive)] bg-emerald-500/10"
                              : "text-[var(--text-soft)]"
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label="Not helpful"
                          onClick={() => {
                            setFeedbackMap((p) => ({
                              ...p,
                              [b.turn.traceId]: "unhelpful",
                            }));
                            startTransition(() => {
                              void submitAiFeedbackAction(
                                b.turn.traceId,
                                "unhelpful"
                              );
                            });
                          }}
                          className={`p-1.5 rounded-full ${
                            feedbackMap[b.turn.traceId] === "unhelpful"
                              ? "text-[var(--negative)] bg-rose-500/10"
                              : "text-[var(--text-soft)]"
                          }`}
                        >
                          <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              )}

              {isAsking && (
                <div className="flex justify-start">
                  <div className="rounded-[1.25rem] rounded-bl-md bg-[var(--bg-chip)] px-4 py-3 text-sm text-[var(--text-muted)]">
                    Thinking…
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="mx-4 mb-2 px-3 py-2 rounded-xl bg-rose-500/10 text-rose-700 text-sm flex gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                {error}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitQuestion();
              }}
              className="p-3 sm:p-4 border-t border-[var(--border-hairline)] flex items-end gap-2"
            >
              <label htmlFor="ask-input" className="visually-hidden">
                Your question
              </label>
              <textarea
                id="ask-input"
                rows={1}
                maxLength={1000}
                value={question}
                disabled={isAsking}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submitQuestion();
                  }
                }}
                placeholder="Ask anything about your money…"
                className="cfm-input !rounded-full !min-h-[46px] !py-3 resize-none"
              />
              <button
                type="submit"
                disabled={isAsking || question.trim().length < 2}
                className="cfm-btn-primary !rounded-full !px-3.5 !min-h-[46px] shrink-0"
                aria-label="Send"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </div>

          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className="flex items-center gap-2 text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] self-start"
            aria-expanded={showNotes}
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform ${showNotes ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
            Saved tips {customUserNotes.length > 0 ? `(${customUserNotes.length})` : ""}
          </button>

          {showNotes && (
            <section className="cfm-card p-5 space-y-4">
              <p className="text-sm text-[var(--text-muted)]">
                Optional notes the advisor can remember (goals, rules, reminders).
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  startTransition(async () => {
                    const res = await addFinancialKnowledgeNoteAction({
                      title: noteTitle,
                      content: noteBody,
                    });
                    if (!res.ok) {
                      setError(res.error || "Could not save tip.");
                      return;
                    }
                    setNoteTitle("");
                    setNoteBody("");
                  });
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={100}
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Tip title"
                  className="cfm-input"
                />
                <textarea
                  required
                  minLength={10}
                  maxLength={1500}
                  rows={3}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="What should the advisor remember?"
                  className="cfm-input"
                />
                <button type="submit" disabled={isMutating} className="cfm-btn-secondary text-sm">
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Save tip
                </button>
              </form>

              {customUserNotes.length > 0 && (
                <ul className="space-y-2" role="list">
                  {customUserNotes.map((n) => (
                    <li
                      key={n.id}
                      className="flex items-start justify-between gap-3 p-3 rounded-2xl bg-[var(--bg-chip)] text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{n.title}</p>
                        <p className="text-[var(--text-muted)] line-clamp-2 mt-0.5">
                          {n.content}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete ${n.title}`}
                        onClick={() =>
                          startTransition(async () => {
                            await deleteKnowledgeNoteAction(n.id);
                          })
                        }
                        className="text-[var(--text-soft)] hover:text-[var(--negative)] p-1"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {initialHistory.length > 0 && (
                <p className="text-xs text-[var(--text-soft)]">
                  {initialHistory.length} earlier advisor answers are saved in your
                  private history.
                </p>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
