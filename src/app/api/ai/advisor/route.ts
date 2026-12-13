import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import { runEthicalRagAdvisor } from "@/lib/ai/rag-engine";

export const maxDuration = 60;

const requestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "Question must be at least 3 characters.")
    .max(1000, "Question cannot exceed 1000 characters."),
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  refresh: z.boolean().optional(),
  pagePath: z.string().max(200).optional(),
});

export async function POST(request: NextRequest) {
  const user = await requireAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid question." },
      { status: 400 }
    );
  }

  try {
    const result = await runEthicalRagAdvisor(user, parsed.data.question, {
      month: parsed.data.month,
      refreshKnowledge: parsed.data.refresh === true,
      pagePath: parsed.data.pagePath,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Advisor service error occurred.";
    const status = msg.startsWith("AI_CONSENT_REQUIRED")
      ? 403
      : msg.startsWith("Rate limit reached")
        ? 429
        : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
