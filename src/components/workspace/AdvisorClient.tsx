"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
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
  RefreshCw,
  Eraser,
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

export interface AdvisorLiveMetrics {
  month: string;
  monthKey: string;
  currency: string;
  income: string;
  spent: string;
  net: string;
  txCount: number;
}

const QUICK_ASKS = [
  "Am I overspending this month?",
  "Where can I save money?",
  "How is my budget looking?",
];

type ChatBubble =
  | { id: string; role: "user"; text: string }
  | {
      id: string;
      role: "assistant";
      text: string;
      turn?: AdvisorTurnResponse;
      fromHistory?: boolean;
    };

function historyToBubbles(history: AuditHistoryItem[]): ChatBubble[] {
  const chronological = [...history].reverse();
  const out: ChatBubble[] = [];
  for (const h of chronological) {
    if (h.queryRedacted?.trim()) {
      out.push({
        id: `hist-u-${h.traceId}`,
        role: "user",
        text: h.queryRedacted,
      });
    }
    if (h.responsePreview?.trim()) {
      out.push({
        id: `hist-a-${h.traceId}`,
        role: "assistant",
        text: h.responsePreview,
        fromHistory: true,
      });
    }
  }
  return out.slice(-20);
}

export function AdvisorClient({
  profile,
  initialHistory,
  initialNotes,
  liveMetrics,
}: {
  profile: UserWorkspaceProfile;
  initialHistory: AuditHistoryItem[];
  initialNotes: KnowledgeNoteItem[];
  liveMetrics: AdvisorLiveMetrics;
}) {
  const [consentEnabled, setConsentEnabled] = useState(
    profile.aiConsentEnabled
  );
  const [question, setQuestion] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [bubbles, setBubbles] = useState<ChatBubble[]>(() =>
    historyToBubbles(initialHistory)
  );
  const [feedbackMap, setFeedbackMap] = useState<
    Record<string, "helpful" | "unhelpful">
  >(() => {
    const m: Record<string, "helpful" | "unhelpful"> = {};
    for (const h of initialHistory) {
      if (h.userFeedback) m[h.traceId] = h.userFeedback;
    }
    return m;
  });
  const [showNotes, setShowNotes] = useState(false);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [metrics, setMetrics] = useState(liveMetrics);
  const [needsFreshSync, setNeedsFreshSync] = useState(true);
  const [isMutating, startTransition] = useTransition();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const customUserNotes = initialNotes.filter((n) => n.sourceType === "user_note");

  const monthTabs = useMemo(() => {
    const now = new Date();
    const tabs: Array<{ key: string; label: string }> = [];
    for (let i = 3; i >= 0; i--) {
      const d = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)
      );
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      tabs.push({
        key,
        label: d.toLocaleString("en", { month: "short", timeZone: "UTC" }),
      });
    }
    return tabs;
  }, []);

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

  const syncKnowledge = async () => {
    setIsSyncing(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/refresh", { method: "POST" });
      const data = (await res.json()) as {
        ok?: boolean;
        months?: string[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Could not sync ledger to AI.");
        return;
      }
      setNeedsFreshSync(false);
      setSyncNote(
        `Synced ${data.months?.length ?? 0} months · ${metrics.month}`
      );
      setMetrics((prev) => ({ ...prev }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed.");
    } finally {
      setIsSyncing(false);
    }
  };

  const submitQuestion = async (textToAsk?: string) => {
    const q = (textToAsk ?? question).trim();
    if (!q || isAsking || !consentEnabled) return;

    const userBubbleId = `u-${Date.now()}`;
    setBubbles((prev) => [...prev, { id: userBubbleId, role: "user", text: q }]);
    setIsAsking(true);
    setError(null);
    if (!textToAsk) setQuestion("");

    try {
      const res = await fetch("/api/ai/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          month: metrics.monthKey,
          refresh: needsFreshSync,
        }),
      });
      const data = (await res.json()) as AdvisorTurnResponse & { error?: string };
      if (!res.ok) {
        setError(data.error || "Advisor could not answer right now.");
        return;
      }
      setNeedsFreshSync(false);
      setBubbles((prev) => [
        ...prev,
        {
          id: data.traceId,
          role: "assistant",
          text: data.answer,
          turn: data,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setIsAsking(false);
      inputRef.current?.focus();
    }
  };

  const selectMonth = (key: string) => {
    if (key === metrics.monthKey) return;
    const [y, m] = key.split("-").map(Number);
    const label = new Date(Date.UTC(y!, (m ?? 1) - 1, 1)).toLocaleString(
      "en",
      { month: "short", year: "numeric", timeZone: "UTC" }
    );
    setMetrics((prev) => ({ ...prev, monthKey: key, month: label }));
    setNeedsFreshSync(true);
    setSyncNote(`Switched to ${label} — next answer uses that month.`);
  };

  return (
    <div className="cfm-chat-shell">
      <header className="cfm-chat-topbar">
        <div className="min-w-0">
          <h1
            id="main-content"
            tabIndex={-1}
            className="text-lg font-extrabold tracking-tight flex items-center gap-2"
          >
            <span className="w-8 h-8 rounded-xl bg-[var(--accent-yellow)] text-[#171717] grid place-items-center shrink-0">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </span>
            Money chat
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate pl-10">
            Live ledger · {metrics.month} · {metrics.txCount} tx · spent{" "}
            {metrics.spent}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void syncKnowledge()}
            disabled={isSyncing || !consentEnabled}
            className="cfm-icon-btn !w-9 !h-9"
            aria-label="Refresh AI from ledger"
            title="Sync latest data into AI"
          >
            <RefreshCw
              className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => setBubbles([])}
            className="cfm-icon-btn !w-9 !h-9"
            aria-label="Clear chat"
            title="Clear chat"
          >
            <Eraser className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {!consentEnabled ? (
        <section className="cfm-card m-4 p-6 space-y-4">
          <div className="flex gap-3">
            <Lock
              className="w-5 h-5 text-[var(--accent-red)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h2 className="font-bold">Turn on the advisor</h2>
              <p className="text-sm text-[var(--text-muted)] mt-1 leading-relaxed">
                We scrub personal details before sending a question. After you
                import Excel data, tap refresh so chat uses the new numbers.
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
          <div
            className="cfm-chat-months"
            role="tablist"
            aria-label="Month for AI"
          >
            {monthTabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={t.key === metrics.monthKey}
                onClick={() => selectMonth(t.key)}
                className="cfm-month-tab"
              >
                {t.label}
              </button>
            ))}
          </div>

          {(syncNote || needsFreshSync) && (
            <p className="px-4 text-[11px] text-[var(--text-soft)]" role="status">
              {needsFreshSync
                ? "Ledger changed — next reply will re-sync AI knowledge."
                : syncNote}
            </p>
          )}

          <div ref={scrollerRef} className="cfm-chat-scroll" aria-live="polite">
            {bubbles.length === 0 && !isAsking && (
              <div className="h-full min-h-[12rem] grid place-items-center text-center px-4">
                <div className="space-y-4 max-w-sm">
                  <p className="text-sm text-[var(--text-muted)]">
                    Ask about {metrics.month}. Quick starts:
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {QUICK_ASKS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void submitQuestion(q)}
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
                  <div className="cfm-chat-bubble cfm-chat-bubble-user">
                    {b.text}
                  </div>
                </div>
              ) : (
                <div key={b.id} className="flex justify-start">
                  <div className="max-w-[92%] space-y-1.5">
                    <div className="cfm-chat-bubble cfm-chat-bubble-ai">
                      {b.text}
                    </div>
                    {b.turn && (
                      <div className="flex items-center gap-1.5 pl-1">
                        <button
                          type="button"
                          aria-label="Helpful"
                          onClick={() => {
                            setFeedbackMap((p) => ({
                              ...p,
                              [b.turn!.traceId]: "helpful",
                            }));
                            startTransition(() => {
                              void submitAiFeedbackAction(
                                b.turn!.traceId,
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
                              [b.turn!.traceId]: "unhelpful",
                            }));
                            startTransition(() => {
                              void submitAiFeedbackAction(
                                b.turn!.traceId,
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
                          <ThumbsDown
                            className="w-3.5 h-3.5"
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )
            )}

            {isAsking && (
              <div className="flex justify-start">
                <div className="cfm-chat-bubble cfm-chat-bubble-ai text-[var(--text-muted)]">
                  <span className="cfm-chat-typing">
                    <i />
                    <i />
                    <i />
                  </span>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mx-4 mb-2 px-3 py-2 rounded-xl bg-rose-500/10 text-rose-700 text-sm flex gap-2"
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitQuestion();
            }}
            className="cfm-chat-composer"
          >
            <label htmlFor="ask-input" className="visually-hidden">
              Your question
            </label>
            <textarea
              ref={inputRef}
              id="ask-input"
              rows={1}
              maxLength={1000}
              value={question}
              disabled={isAsking}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  void submitQuestion();
                }
              }}
              placeholder={`Ask about ${metrics.month}…`}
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

          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className="flex items-center gap-2 text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] self-start px-4 pb-2"
            aria-expanded={showNotes}
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform ${showNotes ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
            Tips {customUserNotes.length > 0 ? `(${customUserNotes.length})` : ""}
          </button>

          {showNotes && (
            <section className="cfm-card mx-4 mb-4 p-5 space-y-4">
              <p className="text-sm text-[var(--text-muted)]">
                Notes the advisor can remember.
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
                    setNeedsFreshSync(true);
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
                <button
                  type="submit"
                  disabled={isMutating}
                  className="cfm-btn-secondary text-sm"
                >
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
                            setNeedsFreshSync(true);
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
            </section>
          )}
        </>
      )}
    </div>
  );
}
