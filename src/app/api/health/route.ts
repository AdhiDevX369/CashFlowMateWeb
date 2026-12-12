import { NextResponse } from "next/server";
import { pgClient } from "@/lib/db";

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
  } catch {
    return NextResponse.json(
      {
        status: "unhealthy",
        service: "cashflowmate-web",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
