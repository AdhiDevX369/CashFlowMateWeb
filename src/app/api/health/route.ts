import { NextResponse } from "next/server";
import { pgClient } from "@/lib/db";

function classifyDbError(err: unknown): { code: string; detail: string } {
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();

  if (lower.includes("missing dburi") || lower.includes("dburi")) {
    return {
      code: "DBURI_MISSING",
      detail: "DBURI is missing or invalid in Vercel environment variables.",
    };
  }
  if (lower.includes("password") || lower.includes("authentication")) {
    return {
      code: "DB_AUTH_FAILED",
      detail: "Database rejected credentials. Check URL-encoded password in DBURI.",
    };
  }
  if (
    lower.includes("enotfound") ||
    lower.includes("getaddrinfo") ||
    lower.includes("connect") ||
    lower.includes("timeout") ||
    lower.includes("econnrefused") ||
    lower.includes("enetunreach")
  ) {
    return {
      code: "DB_UNREACHABLE",
      detail:
        "Cannot reach Postgres. On Vercel use the Supabase Transaction Pooler URI (port 6543).",
    };
  }
  if (lower.includes("ssl")) {
    return {
      code: "DB_SSL_FAILED",
      detail: "SSL handshake failed against Supabase. Prefer pooler URI with sslmode=require.",
    };
  }

  return {
    code: "DB_ERROR",
    detail: message.slice(0, 180),
  };
}

export async function GET() {
  try {
    const rows = await pgClient<Array<{ ok: number }>>`SELECT 1::int AS ok`;
    const ok = rows[0]?.ok ?? 0;
    return NextResponse.json(
      {
        status: ok === 1 ? "healthy" : "degraded",
        service: "cashflowmate-web",
        version: "2.0.0",
        timestamp: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (err) {
    const classified = classifyDbError(err);
    return NextResponse.json(
      {
        status: "unhealthy",
        service: "cashflowmate-web",
        ...classified,
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
