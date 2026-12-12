-- ============================================================================
-- CashFlowMate v2 — PostgreSQL + pgvector + RLS + Triggers + Seed Playbook
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  display_name text NOT NULL DEFAULT 'CashFlow Member',
  preferred_currency varchar(3) NOT NULL DEFAULT 'LKR',
  billing_cycle_day integer NOT NULL DEFAULT 1 CHECK (billing_cycle_day BETWEEN 1 AND 28),
  tax_rate_bps integer NOT NULL DEFAULT 0 CHECK (tax_rate_bps BETWEEN 0 AND 10000),
  ai_consent_enabled boolean NOT NULL DEFAULT false,
  ai_consent_updated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. DYNAMIC CATEGORIES
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('income', 'expense')),
  group_type text NOT NULL DEFAULT 'personal' CHECK (group_type IN ('personal', 'work', 'donation', 'investment', 'custom')),
  color text NOT NULL DEFAULT '#3C8775',
  icon text NOT NULL DEFAULT 'wallet',
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name, kind)
);

CREATE INDEX IF NOT EXISTS idx_categories_user_kind
  ON public.categories (user_id, kind)
  WHERE is_archived = false;

-- 3. DYNAMIC BUDGETS (Master & Category-scoped)
CREATE TABLE IF NOT EXISTS public.budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.categories(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Monthly Master Budget',
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency varchar(3) NOT NULL DEFAULT 'LKR',
  period_start date NOT NULL,
  period_end date NOT NULL CHECK (period_end >= period_start),
  alert_threshold_pct integer NOT NULL DEFAULT 80 CHECK (alert_threshold_pct BETWEEN 1 AND 100),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_budgets_user_period
  ON public.budgets (user_id, period_start DESC, period_end DESC);

-- 4. TRANSACTIONS (Minor-unit BIGINT + Keyset Pagination Index + Idempotency)
CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('income', 'expense')),
  status text NOT NULL DEFAULT 'done' CHECK (status IN ('done', 'ongoing', 'pending')),
  group_type text NOT NULL DEFAULT 'personal' CHECK (group_type IN ('personal', 'work', 'donation', 'investment', 'custom')),
  title text NOT NULL,
  description text,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency varchar(3) NOT NULL DEFAULT 'LKR',
  occurred_at date NOT NULL DEFAULT CURRENT_DATE,
  tags text[] NOT NULL DEFAULT '{}',
  is_recurring boolean NOT NULL DEFAULT false,
  recurring_interval text CHECK (recurring_interval IN ('weekly', 'monthly', 'yearly') OR recurring_interval IS NULL),
  idempotency_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);

-- Composite B-Tree index for O(log N) cursor/keyset pagination & range scans
CREATE INDEX IF NOT EXISTS idx_transactions_user_keyset
  ON public.transactions (user_id, occurred_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_category
  ON public.transactions (user_id, category_id);

-- 5. MONTHLY ROLLUPS (Fast O(1) Dashboard & Historical Aggregations)
CREATE TABLE IF NOT EXISTS public.monthly_rollups (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  year_month char(7) NOT NULL,
  income_minor bigint NOT NULL DEFAULT 0,
  expense_minor bigint NOT NULL DEFAULT 0,
  tx_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, year_month)
);

-- Trigger function to keep monthly_rollups accurate on every transaction mutation
CREATE OR REPLACE FUNCTION public.recompute_monthly_rollup_for(p_user_id uuid, p_ym char(7))
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_income bigint;
  v_expense bigint;
  v_count integer;
BEGIN
  SELECT
    COALESCE(SUM(CASE WHEN kind = 'income' AND status <> 'pending' THEN amount_minor ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN kind = 'expense' AND status <> 'pending' THEN amount_minor ELSE 0 END), 0),
    COUNT(*)::integer
  INTO v_income, v_expense, v_count
  FROM public.transactions
  WHERE user_id = p_user_id
    AND to_char(occurred_at, 'YYYY-MM') = p_ym;

  IF v_count = 0 THEN
    DELETE FROM public.monthly_rollups
    WHERE user_id = p_user_id AND year_month = p_ym;
  ELSE
    INSERT INTO public.monthly_rollups (user_id, year_month, income_minor, expense_minor, tx_count, updated_at)
    VALUES (p_user_id, p_ym, v_income, v_expense, v_count, now())
    ON CONFLICT (user_id, year_month)
    DO UPDATE SET
      income_minor = EXCLUDED.income_minor,
      expense_minor = EXCLUDED.expense_minor,
      tx_count = EXCLUDED.tx_count,
      updated_at = now();
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_fn_transactions_rollup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.recompute_monthly_rollup_for(NEW.user_id, to_char(NEW.occurred_at, 'YYYY-MM')::char(7));
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.recompute_monthly_rollup_for(OLD.user_id, to_char(OLD.occurred_at, 'YYYY-MM')::char(7));
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    PERFORM public.recompute_monthly_rollup_for(OLD.user_id, to_char(OLD.occurred_at, 'YYYY-MM')::char(7));
    IF to_char(NEW.occurred_at, 'YYYY-MM') <> to_char(OLD.occurred_at, 'YYYY-MM') OR NEW.user_id <> OLD.user_id THEN
      PERFORM public.recompute_monthly_rollup_for(NEW.user_id, to_char(NEW.occurred_at, 'YYYY-MM')::char(7));
    END IF;
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_transactions_rollup ON public.transactions;
CREATE TRIGGER trg_transactions_rollup
AFTER INSERT OR UPDATE OR DELETE ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.trg_fn_transactions_rollup();

-- 6. SMALL RAG KNOWLEDGE CHUNKS (pgvector HNSW + Full-Text GIN)
CREATE TABLE IF NOT EXISTS public.knowledge_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  source_type text NOT NULL CHECK (source_type IN ('monthly_summary', 'budget_rule', 'user_note', 'finance_guide')),
  source_ref text NOT NULL,
  title text NOT NULL,
  content text NOT NULL,
  content_hash text NOT NULL,
  fts tsvector GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content, ''))
  ) STORED,
  embedding vector(1536),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (user_id, source_type, source_ref)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_fts
  ON public.knowledge_chunks USING GIN (fts);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_hnsw
  ON public.knowledge_chunks USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_user
  ON public.knowledge_chunks (user_id, source_type);

-- 7. AI AUDIT LOGS (AI Traceability, Provenance & Ethics)
CREATE TABLE IF NOT EXISTS public.ai_audit_logs (
  trace_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  prompt_version text NOT NULL,
  model_id text NOT NULL,
  query_redacted text NOT NULL,
  pii_redacted_count integer NOT NULL DEFAULT 0,
  pii_types text[] NOT NULL DEFAULT '{}',
  retrieved_sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  deterministic_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  response_preview text,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  latency_ms integer NOT NULL DEFAULT 0,
  user_feedback text CHECK (user_feedback IN ('helpful', 'unhelpful') OR user_feedback IS NULL),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_audit_logs_user_created
  ON public.ai_audit_logs (user_id, created_at DESC);

-- ============================================================================
-- AUTO-ONBOARDING TRIGGER ON auth.users
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
BEGIN
  v_name := COALESCE(
    NEW.raw_user_meta_data ->> 'display_name',
    NEW.raw_user_meta_data ->> 'full_name',
    split_part(COALESCE(NEW.email, 'member'), '@', 1)
  );

  INSERT INTO public.profiles (id, email, display_name)
  VALUES (NEW.id, NEW.email, v_name)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.categories (user_id, name, kind, group_type, color, icon)
  VALUES
    (NEW.id, 'Salary & Payroll', 'income', 'work', '#16a34a', 'briefcase'),
    (NEW.id, 'Freelance & Business', 'income', 'work', '#0d9488', 'trending-up'),
    (NEW.id, 'Food & Groceries', 'expense', 'personal', '#3C8775', 'utensils'),
    (NEW.id, 'Transportation', 'expense', 'personal', '#f59e0b', 'car'),
    (NEW.id, 'Housing & Utilities', 'expense', 'personal', '#2563eb', 'home'),
    (NEW.id, 'Work & Equipment', 'expense', 'work', '#7c3aed', 'laptop'),
    (NEW.id, 'Entertainment & Leisure', 'expense', 'personal', '#ec4899', 'sparkles'),
    (NEW.id, 'Donations & Charity', 'expense', 'donation', '#dc2626', 'heart')
  ON CONFLICT (user_id, name, kind) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS) POLICIES — STRICT TENANT ISOLATION
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_rollups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles policies
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Categories policies
DROP POLICY IF EXISTS "categories_all_own" ON public.categories;
CREATE POLICY "categories_all_own" ON public.categories
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Budgets policies
DROP POLICY IF EXISTS "budgets_all_own" ON public.budgets;
CREATE POLICY "budgets_all_own" ON public.budgets
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Transactions policies
DROP POLICY IF EXISTS "transactions_all_own" ON public.transactions;
CREATE POLICY "transactions_all_own" ON public.transactions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Monthly Rollups policies
DROP POLICY IF EXISTS "rollups_select_own" ON public.monthly_rollups;
CREATE POLICY "rollups_select_own" ON public.monthly_rollups
  FOR SELECT USING (auth.uid() = user_id);

-- Knowledge Chunks policies (User owns their chunks; global finance guides are read-only)
DROP POLICY IF EXISTS "chunks_select_own_or_global" ON public.knowledge_chunks;
CREATE POLICY "chunks_select_own_or_global" ON public.knowledge_chunks
  FOR SELECT USING (auth.uid() = user_id OR user_id IS NULL);

DROP POLICY IF EXISTS "chunks_write_own" ON public.knowledge_chunks;
CREATE POLICY "chunks_write_own" ON public.knowledge_chunks
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "chunks_update_own" ON public.knowledge_chunks;
CREATE POLICY "chunks_update_own" ON public.knowledge_chunks
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "chunks_delete_own" ON public.knowledge_chunks;
CREATE POLICY "chunks_delete_own" ON public.knowledge_chunks
  FOR DELETE USING (auth.uid() = user_id);

-- AI Audit Logs policies
DROP POLICY IF EXISTS "ai_logs_select_own" ON public.ai_audit_logs;
CREATE POLICY "ai_logs_select_own" ON public.ai_audit_logs
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "ai_logs_insert_own" ON public.ai_audit_logs;
CREATE POLICY "ai_logs_insert_own" ON public.ai_audit_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "ai_logs_update_own" ON public.ai_audit_logs;
CREATE POLICY "ai_logs_update_own" ON public.ai_audit_logs
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "ai_logs_delete_own" ON public.ai_audit_logs;
CREATE POLICY "ai_logs_delete_own" ON public.ai_audit_logs
  FOR DELETE USING (auth.uid() = user_id);

-- ============================================================================
-- SEED CURATED PERSONAL FINANCE PLAYBOOK (Global RAG Grounding Knowledge)
-- ============================================================================
INSERT INTO public.knowledge_chunks (user_id, source_type, source_ref, title, content, content_hash)
VALUES
  (
    NULL,
    'finance_guide',
    'guide-50-30-20',
    '50/30/20 Dynamic Budgeting Framework',
    'The 50/30/20 framework allocates net monthly income into three buckets: 50% for Needs (housing, utilities, groceries, essential transport), 30% for Wants (dining out, entertainment, non-essential upgrades), and 20% for Savings, Emergency Reserves, and Debt Repayment. In high-inflation periods, adjusting to 60/20/20 preserves savings discipline while covering essential costs.',
    encode(digest('guide-50-30-20-v1', 'sha256'), 'hex')
  ),
  (
    NULL,
    'finance_guide',
    'guide-emergency-fund',
    'Emergency Fund & Liquidity Buffer Rule',
    'Maintain 3 to 6 months of essential living expenses (Needs + recurring obligations) in a liquid, low-risk account before taking volatile financial risks. Freelancers and variable-income professionals should target 6 months of baseline expenses to smooth cash-flow dips.',
    encode(digest('guide-emergency-fund-v1', 'sha256'), 'hex')
  ),
  (
    NULL,
    'finance_guide',
    'guide-burn-rate',
    'Burn Rate Velocity & 80% Early Alert Rule',
    'Budget overruns happen when daily burn-rate velocity exceeds the elapsed time ratio of a budget cycle. For example, if 80% of a monthly budget is consumed by day 15 (50% of the cycle), projected month-end spend is 160% of budget. Pausing discretionary spending when hitting the 80% alert threshold prevents deficits.',
    encode(digest('guide-burn-rate-v1', 'sha256'), 'hex')
  ),
  (
    NULL,
    'finance_guide',
    'guide-work-vs-personal',
    'Separating Work, Personal, and Tax Reserves',
    'Always tag business or freelance operating expenses separately from personal lifestyle spending. When tax or deduction obligations apply, set aside the configured tax percentage from gross income immediately upon receipt so net available balance reflects true spendable cash.',
    encode(digest('guide-work-vs-personal-v1', 'sha256'), 'hex')
  ),
  (
    NULL,
    'finance_guide',
    'guide-recurring-audit',
    'Recurring Expense & Pending Obligation Audit',
    'Review recurring subscriptions and pending obligations at the start of every billing cycle. Pending expenses reduce true free cash flow even before cash leaves the account, so treat high-certainty pending bills as committed funds when planning discretionary purchases.',
    encode(digest('guide-recurring-audit-v1', 'sha256'), 'hex')
  )
ON CONFLICT (user_id, source_type, source_ref) DO NOTHING;
