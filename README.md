# CashFlowMate v2

Secure, fully dynamic personal finance management & ethical Small-RAG financial advisor built with **Next.js (App Router + TypeScript)**, **Supabase PostgreSQL (`pgvector` + Row-Level Security)**, **Drizzle ORM**, and **OpenRouter (`google/gemini-3.5-flash`)**.

## Key Capabilities
- **Zero-Drift Currency Math:** Stores and computes all monetary figures in 64-bit integer minor units (`BIGINT` cents/satha) with dynamic multi-currency formatting (`LKR`, `USD`, `EUR`, `GBP`, `INR`, `AUD`).
- **PostgreSQL Row-Level Security (RLS):** Strict tenant isolation (`auth.uid() = user_id`) across `profiles`, `categories`, `budgets`, `transactions`, `monthly_rollups`, `knowledge_chunks`, and `ai_audit_logs`.
- **Practical DSA & System Design:**
  - `PrefixSumSeries` (`O(N)` build, `O(1)` range totals & 7d/30d burn-rate velocity)
  - Sliding-window Z-score spending spike anomaly detection
  - `BoundedMinHeap` (`O(N log K)`) Top-K category & budget overrun alerts
  - Composite B-Tree Keyset Cursor Pagination `(user_id, occurred_at DESC, id DESC)`
  - Database trigger-maintained `monthly_rollups` & transaction idempotency keys
- **Ethical Small RAG (`google/gemini-3.5-flash`):**
  - Hybrid `pgvector` HNSW cosine search + PostgreSQL `tsvector` GIN full-text search fused via Reciprocal Rank Fusion (RRF)
  - SHA-256 content-hash deduplicated embeddings
  - Local PII redaction gate (emails, phone numbers, NICs, card/account numbers) before OpenRouter API calls
  - Deterministic math grounding + inspectable `trace_id` provenance drawer + explicit user consent & 1-click AI data erasure

## Quick Start

```bash
cp .env.example .env
npm install
npm run db:migrate
npm run dev
```

## Verification & CI Commands

```bash
npm run typecheck
npm test
npm run db:verify
npm run build
```
