import "server-only";
import { generateOpenRouterChat } from "./openrouter";
import { humanizeImportTitle } from "@/lib/finance/humanize-title";

/**
 * Batch-polish transaction titles via OpenRouter.
 * Falls back to deterministic humanizeImportTitle when AI is unavailable.
 */
export async function polishImportTitles(
  titles: string[]
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(titles.map((t) => t.trim()).filter(Boolean))];

  for (const t of unique) {
    map.set(t, humanizeImportTitle(t));
  }

  if (unique.length === 0) return map;

  const CHUNK = 40;
  for (let i = 0; i < unique.length; i += CHUNK) {
    const slice = unique.slice(i, i + CHUNK);
    try {
      const completion = await generateOpenRouterChat(
        [
          {
            role: "system",
            content: [
              "Rename bank memos into short friendly transaction titles.",
              "Return ONLY a JSON string array — same length & order as input.",
              "Max 36 characters. Title Case names.",
              "Drop account numbers, a/c masks, bank legal names, fee brackets.",
              "Examples:",
              "\"Mobile reload Dialog …6714\" → \"Dialog reload\"",
              "\"MMDD EKANAYAKA (People's Bank, a/c …4695)\" → \"Transfer to Mmdd Ekanayaka\"",
              "\"Credit card payment to Adithya Bandara (Commercial Bank PLC, card …8594) [incl. fee LKR 25.00]\" → \"Card payment\"",
              "\"NSB Jayamanne (Seylan Bank PLC, a/c …2120) — Video Edits\" → \"Nsb Jayamanne · Video Edits\"",
              "\"Netflix Standard\" → \"Netflix\"",
            ].join("\n"),
          },
          {
            role: "user",
            content: JSON.stringify(slice),
          },
        ],
        { temperature: 0.1, maxTokens: 1200, timeoutMs: 20_000 }
      );

      const text = completion.content
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      const parsed = JSON.parse(text) as unknown;
      if (!Array.isArray(parsed) || parsed.length !== slice.length) continue;

      for (let j = 0; j < slice.length; j++) {
        const original = slice[j]!;
        const polished = String(parsed[j] ?? "")
          .trim()
          .replace(/\s+/g, " ")
          .slice(0, 120);
        if (polished.length >= 2) {
          map.set(original, polished);
        }
      }
    } catch {
      // keep deterministic humanize fallbacks already in map
    }
  }

  return map;
}
