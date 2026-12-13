import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import {
  computeCalendarMonthWindow,
  getDashboardSnapshot,
} from "@/lib/finance/queries";
import { buildBotLedgerContext } from "@/lib/ai/bot-context";

export const maxDuration = 30;

/** Live DB ledger snapshot for the floating Cash bot. */
export async function GET() {
  const user = await requireAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const now = new Date();
    const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const window = computeCalendarMonthWindow(monthKey)!;
    const snapshot = await getDashboardSnapshot(user, {
      from: window.periodStart,
      to: window.periodEnd,
    });
    const ledger = await buildBotLedgerContext(user.id, snapshot);
    return NextResponse.json({
      ok: true,
      consent: snapshot.profile.aiConsentEnabled,
      ledger,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not load bot context.",
      },
      { status: 500 }
    );
  }
}
