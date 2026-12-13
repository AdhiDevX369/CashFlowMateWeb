import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import { refreshUserAiKnowledge } from "@/lib/ai/rag-engine";

export const maxDuration = 60;

/** Rebuild AI knowledge from the live ledger after imports / money changes. */
export async function POST() {
  const user = await requireAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  try {
    const result = await refreshUserAiKnowledge(user);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Could not refresh AI knowledge.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
