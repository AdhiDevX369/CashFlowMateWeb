# CashFlowMate v2

Secure, fully dynamic personal finance management & ethical Small-RAG financial advisor built with **Next.js (App Router + TypeScript)**, **Supabase PostgreSQL (`pgvector` + Row-Level Security)**, **Drizzle ORM**, and **OpenRouter (`google/gemini-3.5-flash`)**.

UI follows a production banking-dashboard aesthetic (charcoal sidebar, cream canvas, red balance hero, mustard AI accent) with Recharts analytics.

## Environments

| Mode | Command | Env files | Backend |
| --- | --- | --- | --- |
| **Dev (local)** | `npm run dev` | `.env.development.local` or `.env.local` | Supabase **dev** project |
| **Web / Prod** | Vercel Production | Vercel Production env vars | Supabase **prod** project |

Templates:

- [`.env.development.example`](./.env.development.example) — local / Preview
- [`.env.production.example`](./.env.production.example) — Vercel Production

Keep **two Supabase projects** (dev + prod) so migrations and seed data never touch live users by accident.

## Key Capabilities

- **Zero-Drift Currency Math:** Stores and computes all monetary figures in 64-bit integer minor units (`BIGINT` cents/satha) with dynamic multi-currency formatting (`LKR`, `USD`, `EUR`, `GBP`, `INR`, `AUD`).
- **PostgreSQL Row-Level Security (RLS):** Strict tenant isolation (`auth.uid() = user_id`) across `profiles`, `categories`, `budgets`, `transactions`, `monthly_rollups`, `knowledge_chunks`, and `ai_audit_logs`.
- **Practical DSA & System Design:** Prefix-sum burn rates, Z-score spike alerts, Bounded Min-Heap Top-K budget alerts, keyset pagination, trigger-maintained rollups.
- **Ethical Small RAG (`google/gemini-3.5-flash`):** Hybrid pgvector + FTS via RRF, PII redaction, consent + erase.

## Quick Start (Dev)

```bash
cp .env.development.example .env.development.local
# fill Supabase + DBURI + OpenRouter values
npm install
npm run db:migrate
npm run dev
```

Optional LAN access: `npm run dev:web`

## Production (Vercel + Supabase)

1. Create / select the **production** Supabase project and run migrations:
   ```bash
   # with production DBURI exported
   npm run db:migrate:prod
   ```
2. In Vercel → Project → Settings → Environment Variables, copy every key from `.env.production.example` into **Production** scope. Use the pooler URI (port `6543`) for `DBURI`.
3. Map Preview / Development scopes to the **dev** Supabase project (values from `.env.development.example`).
4. Deploy:
   ```bash
   npm run deploy:prod
   # or push to main (see .github/workflows/deploy.yml)
   ```
5. Custom domain: `https://cashflownate.adithyabandara.com` (already referenced in app metadata).

Auth redirect URLs (set in `.env*` as `NEXT_PUBLIC_AUTH_CALLBACK_URL` /
`NEXT_PUBLIC_AUTH_RESET_CALLBACK_URL`, and mirror in Supabase → Authentication → URL Configuration):

- Dev: `http://localhost:3000/auth/callback` (+ `?next=/reset-password`)
- Prod: `https://cashflownate.adithyabandara.com/auth/callback` (+ reset variant)

## Verification & CI

```bash
npm run typecheck
npm test
npm run db:verify
npm run build
```
