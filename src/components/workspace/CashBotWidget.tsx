"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import {
  Sparkles,
  Send,
  X,
  AlertCircle,
  Lock,
  RefreshCw,
  MessageCircle,
} from "lucide-react";
import type { UserWorkspaceProfile } from "@/lib/finance/queries";
import type { AdvisorTurnResponse } from "@/lib/ai/rag-engine";
import { updateProfileSettingsAction } from "@/app/actions/finance";

type Bubble =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "bot"; text: string };

type LedgerLite = {
  month: string;
  spent: string;
  income: string;
  net: string;
  txCount: number;
  subscriptionCount: number;
  subscriptionTotal: string;
};

const QUICK = [
  "Am I overspending?",
  "Where did my money go?",
  "What about subscriptions?",
];

export function CashBotWidget({ profile }: { profile: UserWorkspaceProfile }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState(profile.aiConsentEnabled);
  const [ledger, setLedger] = useState<LedgerLite | null>(null);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [question, setQuestion] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [isLoadingCtx, setIsLoadingCtx] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsSync, setNeedsSync] = useState(true);
  const [isMutating, startTransition] = useTransition();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scrollerRef.current?.scrollTo({
      top: scrollerRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [bubbles, isAsking, open]);

  const loadContext = async () => {
    setIsLoadingCtx(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/context");
      const data = (await res.json()) as {
        ok?: boolean;
        consent?: boolean;
        ledger?: LedgerLite & Record<string, unknown>;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Could not read ledger.");
        return;
      }
      if (typeof data.consent === "boolean") setConsent(data.consent);
      if (data.ledger) {
        setLedger({
          month: data.ledger.month,
          spent: data.ledger.spent,
          income: data.ledger.income,
          net: data.ledger.net,
          txCount: Number(data.ledger.txCount) || 0,
          subscriptionCount: Number(data.ledger.subscriptionCount) || 0,
          subscriptionTotal: String(data.ledger.subscriptionTotal || ""),
        });
        setBubbles((prev) => {
          if (prev.length > 0) return prev;
          return [
            {
              id: "hi",
              role: "bot",
              text: `Hey — Cash bot here.\nThis month you've spent ${data.ledger!.spent}. Ask me anything.`,
            },
          ];
        });
      }
      setNeedsSync(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setIsLoadingCtx(false);
    }
  };

  useEffect(() => {
    if (open) void loadContext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const enableConsent = () => {
    startTransition(async () => {
      const res = await updateProfileSettingsAction({
        displayName: profile.displayName,
        preferredCurrency: profile.preferredCurrency,
        billingCycleDay: profile.billingCycleDay,
        taxRatePct: profile.taxRateBps / 100,
        aiConsentEnabled: true,
      });
      if (res.ok) {
        setConsent(true);
        void loadContext();
      } else setError(res.error || "Could not enable bot.");
    });
  };

  const ask = async (text?: string) => {
    const q = (text ?? question).trim();
    if (!q || isAsking || !consent) return;
    setBubbles((p) => [...p, { id: `u-${Date.now()}`, role: "user", text: q }]);
    setQuestion("");
    setIsAsking(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          refresh: needsSync,
          pagePath: pathname,
        }),
      });
      const data = (await res.json()) as AdvisorTurnResponse & { error?: string };
      if (!res.ok) {
        setError(data.error || "Bot could not answer.");
        return;
      }
      setNeedsSync(false);
      setBubbles((p) => [
        ...p,
        { id: data.traceId, role: "bot", text: data.answer },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setIsAsking(false);
      inputRef.current?.focus();
    }
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          className="cfm-bot-fab"
          aria-label="Open Cash bot"
          onClick={() => setOpen(true)}
        >
          <MessageCircle className="w-5 h-5" aria-hidden="true" />
        </button>
      )}

      {open && (
        <div className="cfm-bot-panel" role="dialog" aria-label="Cash bot chat">
          <header className="cfm-bot-panel-head">
            <div className="flex items-center gap-2 min-w-0">
              <span className="cfm-chat-avatar !m-0">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold leading-tight">Cash bot</p>
                <p className="text-[10px] text-[var(--text-soft)] truncate">
                  {isLoadingCtx
                    ? "Reading ledger…"
                    : ledger
                      ? `Online · ${ledger.month} · ${ledger.spent}`
                      : "Online"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="cfm-icon-btn !w-8 !h-8"
                aria-label="Refresh from database"
                onClick={() => {
                  setNeedsSync(true);
                  void loadContext();
                }}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoadingCtx ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                className="cfm-icon-btn !w-8 !h-8"
                aria-label="Close chat"
                onClick={() => setOpen(false)}
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {!consent ? (
            <div className="p-4 space-y-3">
              <div className="flex gap-2 text-sm">
                <Lock className="w-4 h-4 text-[var(--accent-red)] shrink-0 mt-0.5" />
                <p className="text-[var(--text-muted)]">
                  Turn on Cash bot to chat about your live spending from the
                  database.
                </p>
              </div>
              <button
                type="button"
                disabled={isMutating}
                onClick={enableConsent}
                className="cfm-btn-primary text-sm w-full"
              >
                {isMutating ? "Enabling…" : "Enable Cash bot"}
              </button>
            </div>
          ) : (
            <>
              <div ref={scrollerRef} className="cfm-bot-panel-scroll">
                {bubbles.map((b) =>
                  b.role === "user" ? (
                    <div key={b.id} className="cfm-chat-row cfm-chat-row-user">
                      <div className="cfm-chat-bubble cfm-chat-bubble-user !max-w-[90%] !text-[0.82rem]">
                        {b.text}
                      </div>
                    </div>
                  ) : (
                    <div key={b.id} className="cfm-chat-row cfm-chat-row-bot">
                      <span className="cfm-chat-avatar" aria-hidden="true">
                        <Sparkles className="w-3 h-3" />
                      </span>
                      <div className="cfm-chat-bubble cfm-chat-bubble-ai !max-w-[88%] !text-[0.82rem]">
                        {b.text}
                      </div>
                    </div>
                  )
                )}
                {isAsking && (
                  <div className="cfm-chat-row cfm-chat-row-bot">
                    <span className="cfm-chat-avatar" aria-hidden="true">
                      <Sparkles className="w-3 h-3" />
                    </span>
                    <div className="cfm-chat-bubble cfm-chat-bubble-ai">
                      <span className="cfm-chat-typing">
                        <i />
                        <i />
                        <i />
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {bubbles.length <= 1 && (
                <div className="flex flex-wrap gap-1.5 px-3 pb-2">
                  {QUICK.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void ask(q)}
                      className="text-[11px] px-2.5 py-1.5 rounded-full bg-[var(--bg-chip)] border border-[var(--border-hairline)]"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className="mx-3 mb-2 text-xs text-rose-700 flex gap-1.5"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {error}
                </p>
              )}

              <form
                className="cfm-bot-panel-composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  void ask();
                }}
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={question}
                  disabled={isAsking}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask Cash bot…"
                  className="cfm-input !rounded-full !min-h-[40px] !py-2 !text-sm"
                  maxLength={1000}
                />
                <button
                  type="submit"
                  disabled={isAsking || question.trim().length < 2}
                  className="cfm-btn-primary !rounded-full !px-3 !min-h-[40px]"
                  aria-label="Send"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </>
  );
}
