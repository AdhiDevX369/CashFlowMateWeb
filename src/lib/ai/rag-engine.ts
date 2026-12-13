import "server-only";
import { createHash } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { db, pgClient } from "@/lib/db";
import {
  aiAuditLogs,
  knowledgeChunks,
  type RetrievedSourceMeta,
} from "@/lib/db/schema";
import { getServerEnv } from "@/env";
import {
  reciprocalRankFusion,
  SlidingWindowRateLimiter,
  type RankedCandidate,
} from "@/lib/dsa/algorithms";
import { formatCurrency } from "@/lib/finance/money";
import {
  computeCalendarMonthWindow,
  getDashboardSnapshot,
  type DashboardSnapshot,
} from "@/lib/finance/queries";
import { redactPii } from "./pii-redactor";
import {
  generateOpenRouterChat,
  generateOpenRouterEmbedding,
} from "./openrouter";

declare global {
  // eslint-disable-next-line no-var
  var __cfmAiRateLimiter: SlidingWindowRateLimiter | undefined;
}

function getAiRateLimiter(): SlidingWindowRateLimiter {
  const env = getServerEnv();
  if (!globalThis.__cfmAiRateLimiter) {
    globalThis.__cfmAiRateLimiter = new SlidingWindowRateLimiter(
      env.AI_RATE_LIMIT_PER_HOUR,
      60 * 60 * 1000
    );
  }
  return globalThis.__cfmAiRateLimiter;
}

interface ChunkRecord {
  id: string;
  sourceType: string;
  title: string;
  content: string;
}

/**
 * SHA-256 Content-Hash Deduplicated Knowledge Synchronizer:
 * Builds a PII-scrubbed semantic summary chunk of the user's live cycle & budget rules,
 * and embeds any un-embedded chunks only when their SHA-256 hash has changed.
 */
export async function syncAndEmbedKnowledge(
  userId: string,
  snapshot: DashboardSnapshot
): Promise<void> {
  const cur = snapshot.profile.preferredCurrency;
  const summaryBody = [
    `Billing Period: ${snapshot.periodStart} to ${snapshot.periodEnd}.`,
    `Total Verified Income: ${formatCurrency(BigInt(snapshot.summary.totalIncomeMinorStr), cur)}.`,
    `Total Verified Expenses: ${formatCurrency(BigInt(snapshot.summary.totalExpenseMinorStr), cur)}.`,
    `Pending Obligations: ${formatCurrency(BigInt(snapshot.summary.pendingExpenseMinorStr), cur)}.`,
    `Master Budget: ${
      snapshot.summary.hasMasterBudget
        ? formatCurrency(BigInt(snapshot.summary.masterBudgetMinorStr), cur)
        : "Not set"
    } (${snapshot.summary.budgetUtilizationPct}% utilized).`,
    `Net Savings Balance (after ${snapshot.profile.taxRateBps / 100}% tax reserve): ${formatCurrency(
      BigInt(snapshot.summary.netBalanceMinorStr),
      cur
    )} (Savings rate: ${snapshot.summary.savingsRatePct}%).`,
    `7-day Daily Burn Rate: ${formatCurrency(BigInt(snapshot.summary.dailyBurn7dMinorStr), cur)}/day.`,
    snapshot.topCategories.length > 0
      ? `Top Spending Categories: ${snapshot.topCategories
          .map(
            (c) =>
              `${c.name} (${formatCurrency(BigInt(c.amountMinorStr), cur)}, ${c.percentage}%)`
          )
          .join("; ")}.`
      : "No recorded expenses in this period yet.",
  ].join(" ");

  const hash = createHash("sha256").update(summaryBody).digest("hex");
  const sourceRef = `cycle-${snapshot.periodStart}`;

  const existing = await pgClient<
    Array<{ id: string; content_hash: string; has_vec: boolean }>
  >`
    SELECT id, content_hash, (embedding IS NOT NULL) AS has_vec
    FROM public.knowledge_chunks
    WHERE user_id = ${userId}::uuid
      AND source_type = 'monthly_summary'
      AND source_ref = ${sourceRef}
    LIMIT 1
  `;

  if (!existing[0] || existing[0].content_hash !== hash || !existing[0].has_vec) {
    const vec = await generateOpenRouterEmbedding(summaryBody);
    const vecLiteral = vec ? `[${vec.join(",")}]` : null;

    await pgClient`
      INSERT INTO public.knowledge_chunks (
        user_id, source_type, source_ref, title, content, content_hash, embedding, updated_at
      )
      VALUES (
        ${userId}::uuid,
        'monthly_summary',
        ${sourceRef},
        ${`Financial Cycle Summary (${snapshot.periodStart} to ${snapshot.periodEnd})`},
        ${summaryBody},
        ${hash},
        ${vecLiteral}::vector,
        now()
      )
      ON CONFLICT (user_id, source_type, source_ref)
      DO UPDATE SET
        content = EXCLUDED.content,
        content_hash = EXCLUDED.content_hash,
        embedding = COALESCE(EXCLUDED.embedding, public.knowledge_chunks.embedding),
        updated_at = now()
    `;
  }

  // Opportunistically backfill up to 3 un-embedded chunks (user notes or global finance guides)
  const unembedded = await pgClient<
    Array<{ id: string; title: string; content: string }>
  >`
    SELECT id, title, content
    FROM public.knowledge_chunks
    WHERE (user_id = ${userId}::uuid OR user_id IS NULL)
      AND embedding IS NULL
    LIMIT 3
  `;

  for (const row of unembedded) {
    const vec = await generateOpenRouterEmbedding(`${row.title}\n${row.content}`);
    if (vec) {
      const vecLiteral = `[${vec.join(",")}]`;
      await pgClient`
        UPDATE public.knowledge_chunks
        SET embedding = ${vecLiteral}::vector, updated_at = now()
        WHERE id = ${row.id}::uuid
      `;
    }
  }
}

/**
 * Hybrid Small-RAG Retriever combining pgvector HNSW Cosine Similarity + PostgreSQL FTS GIN
 * via Reciprocal Rank Fusion (RRF), strictly isolated to `(user_id = $userId OR user_id IS NULL)`.
 */
async function retrieveHybridContext(
  userId: string,
  redactedQuery: string,
  topK = 5
) {
  const queryVec = await generateOpenRouterEmbedding(redactedQuery);

  let vectorCandidates: RankedCandidate<ChunkRecord>[] = [];
  if (queryVec) {
    const vecLiteral = `[${queryVec.join(",")}]`;
    const rows = await pgClient<
      Array<{
        id: string;
        source_type: string;
        title: string;
        content: string;
        similarity: number;
      }>
    >`
      SELECT
        id,
        source_type,
        title,
        content,
        (1 - (embedding <=> ${vecLiteral}::vector))::float AS similarity
      FROM public.knowledge_chunks
      WHERE (user_id = ${userId}::uuid OR user_id IS NULL)
        AND embedding IS NOT NULL
      ORDER BY embedding <=> ${vecLiteral}::vector
      LIMIT 8
    `;

    vectorCandidates = rows.map((r) => ({
      id: r.id,
      score: Math.round(r.similarity * 1000) / 1000,
      payload: {
        id: r.id,
        sourceType: r.source_type,
        title: r.title,
        content: r.content,
      },
    }));
  }

  const ftsRows = await pgClient<
    Array<{
      id: string;
      source_type: string;
      title: string;
      content: string;
      fts_score: number;
    }>
  >`
    SELECT
      id,
      source_type,
      title,
      content,
      ts_rank_cd(fts, websearch_to_tsquery('english', ${redactedQuery}))::float AS fts_score
    FROM public.knowledge_chunks
    WHERE (user_id = ${userId}::uuid OR user_id IS NULL)
      AND fts @@ websearch_to_tsquery('english', ${redactedQuery})
    ORDER BY fts_score DESC
    LIMIT 8
  `;

  const ftsCandidates: RankedCandidate<ChunkRecord>[] = ftsRows.map((r) => ({
    id: r.id,
    score: Math.round(r.fts_score * 1000) / 1000,
    payload: {
      id: r.id,
      sourceType: r.source_type,
      title: r.title,
      content: r.content,
    },
  }));

  let fused = reciprocalRankFusion(vectorCandidates, ftsCandidates, topK);

  // Fallback if query had neither vector match nor exact English FTS stem match
  if (fused.length === 0) {
    const fallbackRows = await pgClient<
      Array<{ id: string; source_type: string; title: string; content: string }>
    >`
      SELECT id, source_type, title, content
      FROM public.knowledge_chunks
      WHERE user_id = ${userId}::uuid OR user_id IS NULL
      ORDER BY (user_id IS NULL) ASC, updated_at DESC
      LIMIT ${topK}
    `;
    fused = fallbackRows.map((r, idx) => ({
      id: r.id,
      payload: {
        id: r.id,
        sourceType: r.source_type,
        title: r.title,
        content: r.content,
      },
      vectorScore: null,
      ftsScore: null,
      rrfScore: Math.round((1 / (60 + idx + 1)) * 1_000_000) / 1_000_000,
    }));
  }

  return fused;
}

export interface AdvisorTurnResponse {
  traceId: string;
  answer: string;
  modelUsed: string;
  promptVersion: string;
  piiRedactedCount: number;
  piiTypes: string[];
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  sources: RetrievedSourceMeta[];
  rateLimitRemaining: number;
}

export async function runEthicalRagAdvisor(
  authUser: {
    id: string;
    email?: string | null;
    user_metadata?: Record<string, unknown>;
  },
  rawQuestion: string,
  options?: { month?: string; refreshKnowledge?: boolean }
): Promise<AdvisorTurnResponse> {
  const startedAt = Date.now();
  const env = getServerEnv();
  const now = new Date();
  const monthKey =
    options?.month && computeCalendarMonthWindow(options.month)
      ? options.month
      : `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const monthWindow = computeCalendarMonthWindow(monthKey);
  const snapshot = await getDashboardSnapshot(
    authUser,
    monthWindow
      ? { from: monthWindow.periodStart, to: monthWindow.periodEnd }
      : undefined
  );

  if (options?.refreshKnowledge) {
    await refreshUserAiKnowledge(authUser);
  }

  // 1. Ethical Consent Gate
  if (!snapshot.profile.aiConsentEnabled) {
    throw new Error(
      "AI_CONSENT_REQUIRED: Please enable Ethical AI Advisor consent in Workspace Settings or the Advisor banner before sending queries."
    );
  }

  // 2. Serverless-Safe Sliding-Window Rate Limit Gate (In-memory fast path + PostgreSQL audit index check)
  const rateCheck = getAiRateLimiter().consume(authUser.id);
  if (!rateCheck.allowed) {
    throw new Error(
      `Rate limit reached (${env.AI_RATE_LIMIT_PER_HOUR} requests/hour). Please retry in ${rateCheck.retryAfterSeconds}s.`
    );
  }

  const recentHourRows = await pgClient<Array<{ cnt: number }>>`
    SELECT COUNT(*)::int AS cnt
    FROM public.ai_audit_logs
    WHERE user_id = ${authUser.id}::uuid
      AND created_at > now() - interval '1 hour'
  `;
  const usedInLastHour = recentHourRows[0]?.cnt ?? 0;
  if (usedInLastHour >= env.AI_RATE_LIMIT_PER_HOUR) {
    throw new Error(
      `Rate limit reached (${env.AI_RATE_LIMIT_PER_HOUR} requests/hour across serverless instances). Please try again shortly.`
    );
  }

  // 3. Deterministic PII Scrubbing Gate
  const redaction = redactPii(rawQuestion.trim());

  // 4. Sync user's latest deterministic summary & run Hybrid RRF Retrieval
  await syncAndEmbedKnowledge(authUser.id, snapshot);
  const retrieved = await retrieveHybridContext(
    authUser.id,
    redaction.redactedText,
    5
  );

  const cur = snapshot.profile.preferredCurrency;
  const monthLabel = new Date(
    `${snapshot.periodStart}T12:00:00Z`
  ).toLocaleString("en", { month: "short", year: "numeric", timeZone: "UTC" });

  const verifiedMetrics = {
    currency: cur,
    month: monthLabel,
    income: formatCurrency(BigInt(snapshot.summary.totalIncomeMinorStr), cur),
    spent: formatCurrency(BigInt(snapshot.summary.totalExpenseMinorStr), cur),
    net: formatCurrency(BigInt(snapshot.summary.netBalanceMinorStr), cur),
    budget: snapshot.summary.hasMasterBudget
      ? formatCurrency(BigInt(snapshot.summary.masterBudgetMinorStr), cur)
      : null,
    budgetUsedPct: snapshot.summary.budgetUtilizationPct,
    savingsRatePct: snapshot.summary.savingsRatePct,
    topAlerts: snapshot.budgetAlerts.slice(0, 3).map((b) => ({
      name: b.name,
      usedPct: b.utilizationPct,
      left: formatCurrency(BigInt(b.remainingMinorStr), cur),
    })),
  };

  const contextBlock = retrieved
    .slice(0, 3)
    .map(
      (item, idx) =>
        `[S${idx + 1} ${item.payload.title}]\n${item.payload.content.slice(0, 500)}`
    )
    .join("\n\n");

  const systemPrompt = [
    `CashFlowMate money coach (${env.AI_PROMPT_VERSION}).`,
    "Reply in chat style — short and clear.",
    "Hard rules:",
    "- Use ONLY numbers from METRICS. Never invent math.",
    "- Max 4 short sentences OR 4 bullets. Prefer under 80 words.",
    "- Lead with a direct answer (Yes/No/It depends + one figure).",
    "- Do NOT open with the date range or \"Based on your verified financial metrics…\".",
    "- Mention the month once at most (e.g. \"in Dec\").",
    "- Cite a source as [S1] only if you used it; skip citations if unused.",
    "- No investment / tax-evasion advice; this is cash-flow guidance only.",
  ].join("\n");

  const userPrompt = [
    "METRICS:",
    JSON.stringify(verifiedMetrics),
    "",
    "SOURCES:",
    contextBlock || "(none)",
    "",
    "QUESTION:",
    redaction.redactedText,
  ].join("\n");

  const completion = await generateOpenRouterChat(
    [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    { temperature: 0.25, maxTokens: 220 }
  );

  const latencyMs = Date.now() - startedAt;
  const sourcesMeta: RetrievedSourceMeta[] = retrieved.map((r) => ({
    id: r.id,
    title: r.payload.title,
    sourceType: r.payload.sourceType,
    vectorScore: r.vectorScore,
    ftsRank: r.ftsScore,
    rrfScore: r.rrfScore,
  }));

  // 5. Persist Immutable AI Trace Audit Log
  const [insertedLog] = await db
    .insert(aiAuditLogs)
    .values({
      userId: authUser.id,
      promptVersion: env.AI_PROMPT_VERSION,
      modelId: completion.modelUsed,
      queryRedacted: redaction.redactedText,
      piiRedactedCount: redaction.redactedCount,
      piiTypes: redaction.piiTypes,
      retrievedSources: sourcesMeta,
      deterministicSnapshot: verifiedMetrics,
      responsePreview: completion.content.slice(0, 1200),
      inputTokens: completion.inputTokens,
      outputTokens: completion.outputTokens,
      latencyMs,
    })
    .returning({ traceId: aiAuditLogs.traceId });

  return {
    traceId: insertedLog?.traceId ?? crypto.randomUUID(),
    answer: completion.content,
    modelUsed: completion.modelUsed,
    promptVersion: env.AI_PROMPT_VERSION,
    piiRedactedCount: redaction.redactedCount,
    piiTypes: redaction.piiTypes,
    latencyMs,
    inputTokens: completion.inputTokens,
    outputTokens: completion.outputTokens,
    sources: sourcesMeta,
    rateLimitRemaining: rateCheck.remaining,
  };
}

function shiftYearMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y!, (m ?? 1) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Rebuild AI knowledge chunks from live ledger for recent calendar months.
 * Call after imports / major money changes so chat answers stay current.
 */
export async function refreshUserAiKnowledge(authUser: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): Promise<{ ok: true; months: string[] }> {
  const now = new Date();
  const current = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const months = [0, 1, 2, 3].map((i) => shiftYearMonth(current, -i));

  for (const ym of months) {
    const window = computeCalendarMonthWindow(ym);
    if (!window) continue;
    const snapshot = await getDashboardSnapshot(authUser, {
      from: window.periodStart,
      to: window.periodEnd,
    });
    await syncAndEmbedKnowledge(authUser.id, snapshot);
  }

  return { ok: true, months };
}

export async function getUserAiAuditHistory(userId: string) {
  const [logs, notes] = await Promise.all([
    db
      .select()
      .from(aiAuditLogs)
      .where(eq(aiAuditLogs.userId, userId))
      .orderBy(desc(aiAuditLogs.createdAt))
      .limit(15),
    db
      .select({
        id: knowledgeChunks.id,
        title: knowledgeChunks.title,
        content: knowledgeChunks.content,
        sourceType: knowledgeChunks.sourceType,
        updatedAt: knowledgeChunks.updatedAt,
      })
      .from(knowledgeChunks)
      .where(eq(knowledgeChunks.userId, userId))
      .orderBy(desc(knowledgeChunks.updatedAt)),
  ]);

  return { logs, notes };
}
