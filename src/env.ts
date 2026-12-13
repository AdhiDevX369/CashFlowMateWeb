import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_ENV: z
    .enum(["development", "preview", "production"])
    .default("development"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_APP_NAME: z.string().min(1).default("CashFlowMate"),
  NEXT_PUBLIC_DEFAULT_CURRENCY: z.string().min(3).max(3).default("LKR"),
  NEXT_PUBLIC_AUTH_CALLBACK_URL: z.string().url(),
  NEXT_PUBLIC_AUTH_RESET_CALLBACK_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .url(
      "Missing NEXT_PUBLIC_SUPABASE_URL in Vercel / .env Environment Variables."
    ),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(
      10,
      "Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) in Environment Variables."
    ),
});

const serverEnvSchema = publicEnvSchema.extend({
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(10).optional(),
  SUPABASE_SECRET_KEY: z.string().min(10).optional(),
  SUPABASE_JWKS_URL: z.string().url().optional(),
  DBURI: z
    .string()
    .min(
      10,
      "Missing DBURI (or DATABASE_URL / POSTGRES_URL) in Vercel Project Settings -> Environment Variables."
    ),
  OPENROUTER_API_KEY: z.string().min(10).optional(),
  OPENROUTER_BASE_URL: z.string().url().default("https://openrouter.ai/api/v1"),
  OPENROUTER_CHAT_MODEL: z.string().min(1).default("google/gemini-3.5-flash"),
  OPENROUTER_EMBEDDING_MODEL: z
    .string()
    .min(1)
    .default("openai/text-embedding-3-small"),
  AI_RATE_LIMIT_PER_HOUR: z.coerce.number().int().positive().default(30),
  AI_PROMPT_VERSION: z.string().min(1).default("v1.0.0"),
});

function stripSlash(u: string): string {
  return u.replace(/\/+$/, "");
}

function resolveAppUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (raw) {
    return stripSlash(raw.startsWith("http") ? raw : `https://${raw}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return stripSlash(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  if (process.env.VERCEL_URL) {
    return stripSlash(`https://${process.env.VERCEL_URL}`);
  }
  return "http://localhost:3000";
}

/** Email confirm / magic-link redirect target for Supabase Auth. */
export function resolveAuthCallbackUrl(): string {
  const raw = process.env.NEXT_PUBLIC_AUTH_CALLBACK_URL?.trim();
  if (raw) return stripSlash(raw);
  return `${resolveAppUrl()}/auth/callback`;
}

/** Password-recovery redirect target for Supabase Auth. */
export function resolveAuthResetCallbackUrl(): string {
  const raw = process.env.NEXT_PUBLIC_AUTH_RESET_CALLBACK_URL?.trim();
  if (raw) return raw; // keep query string
  return `${resolveAuthCallbackUrl()}?next=/reset-password`;
}

function resolveDatabaseUri(): string {
  return (
    process.env.DBURI ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.SUPABASE_DB_URL ||
    process.env.DIRECT_URL ||
    ""
  ).trim();
}

function resolveSupabaseUrl(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  )?.trim();
}

function resolveSupabasePublicKey(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY
  )?.trim();
}

export function hasSupabasePublicConfig(): boolean {
  return Boolean(resolveSupabaseUrl() && resolveSupabasePublicKey());
}

function resolveAppEnv(): "development" | "preview" | "production" {
  const raw = process.env.NEXT_PUBLIC_APP_ENV?.trim();
  if (raw === "development" || raw === "preview" || raw === "production") {
    return raw;
  }
  if (process.env.VERCEL_ENV === "production") return "production";
  if (process.env.VERCEL_ENV === "preview") return "preview";
  if (process.env.NODE_ENV === "production") return "production";
  return "development";
}

export function getPublicEnv() {
  return publicEnvSchema.parse({
    NEXT_PUBLIC_APP_ENV: resolveAppEnv(),
    NEXT_PUBLIC_APP_URL: resolveAppUrl(),
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME || "CashFlowMate",
    NEXT_PUBLIC_DEFAULT_CURRENCY:
      process.env.NEXT_PUBLIC_DEFAULT_CURRENCY || "LKR",
    NEXT_PUBLIC_AUTH_CALLBACK_URL: resolveAuthCallbackUrl(),
    NEXT_PUBLIC_AUTH_RESET_CALLBACK_URL: resolveAuthResetCallbackUrl(),
    NEXT_PUBLIC_SUPABASE_URL: resolveSupabaseUrl(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: resolveSupabasePublicKey(),
  });
}

export function getServerEnv() {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() must only be called on the server.");
  }

  return serverEnvSchema.parse({
    NEXT_PUBLIC_APP_ENV: resolveAppEnv(),
    NEXT_PUBLIC_APP_URL: resolveAppUrl(),
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME || "CashFlowMate",
    NEXT_PUBLIC_DEFAULT_CURRENCY:
      process.env.NEXT_PUBLIC_DEFAULT_CURRENCY || "LKR",
    NEXT_PUBLIC_AUTH_CALLBACK_URL: resolveAuthCallbackUrl(),
    NEXT_PUBLIC_AUTH_RESET_CALLBACK_URL: resolveAuthResetCallbackUrl(),
    NEXT_PUBLIC_SUPABASE_URL: resolveSupabaseUrl(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: resolveSupabasePublicKey(),
    SUPABASE_URL: resolveSupabaseUrl(),
    SUPABASE_PUBLISHABLE_KEY: resolveSupabasePublicKey(),
    SUPABASE_SECRET_KEY: (
      process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
    )?.trim(),
    SUPABASE_JWKS_URL: process.env.SUPABASE_JWKS_URL?.trim(),
    DBURI: resolveDatabaseUri(),
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY?.trim() || undefined,
    OPENROUTER_BASE_URL:
      process.env.OPENROUTER_BASE_URL?.trim() || "https://openrouter.ai/api/v1",
    OPENROUTER_CHAT_MODEL:
      process.env.OPENROUTER_CHAT_MODEL?.trim() || "google/gemini-3.5-flash",
    OPENROUTER_EMBEDDING_MODEL:
      process.env.OPENROUTER_EMBEDDING_MODEL?.trim() ||
      "openai/text-embedding-3-small",
    AI_RATE_LIMIT_PER_HOUR: process.env.AI_RATE_LIMIT_PER_HOUR || "30",
    AI_PROMPT_VERSION: process.env.AI_PROMPT_VERSION || "v1.0.0",
  });
}
