import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  parseMajorToMinor,
  minorToMajorString,
  computeBasisPointsMinor,
  computeUtilizationPct,
} from "@/lib/finance/money";
import {
  PrefixSumSeries,
  detectSpendingAnomalies,
  selectTopK,
  reciprocalRankFusion,
  SlidingWindowRateLimiter,
  encodeKeysetCursor,
  decodeKeysetCursor,
} from "@/lib/dsa/algorithms";
import { redactPii } from "@/lib/ai/pii-redactor";
import { parsePostgresUri } from "@/lib/db/uri";

describe("Deterministic BigInt Minor-Unit Finance Math", () => {
  it("eliminates IEEE-754 floating point drift (0.10 + 0.20 === 0.30)", () => {
    const a = parseMajorToMinor("0.10");
    const b = parseMajorToMinor("0.20");
    expect(a + b).toBe(30n);
    expect(minorToMajorString(a + b)).toBe("0.30");
  });

  it("handles large amounts, commas, and exact half-up rounding", () => {
    expect(parseMajorToMinor("19.99")).toBe(1999n);
    expect(parseMajorToMinor("350,000.755")).toBe(35000076n);
    expect(minorToMajorString(35000076n)).toBe("350000.76");
  });

  it("computes integer basis-point tax reserves and utilization accurately", () => {
    // 25% (2500 bps) of 500,000.00 (50_000_000n) = 125,000.00 (12_500_000n)
    expect(computeBasisPointsMinor(50_000_000n, 2500)).toBe(12_500_000n);
    expect(computeUtilizationPct(615_000_00n, 700_000_00n)).toBe(87.9);
  });
});

describe("Resilient PostgreSQL URI Parser", () => {
  it("parses passwords containing special characters whether raw or URL-encoded", () => {
    const raw =
      "postgresql://postgres:ab&/.$CD,E%FG@db.example.supabase.co:5432/postgres";
    const parsedRaw = parsePostgresUri(raw);
    expect(parsedRaw.host).toBe("db.example.supabase.co");
    expect(parsedRaw.port).toBe(5432);
    expect(parsedRaw.username).toBe("postgres");
    expect(parsedRaw.password).toBe("ab&/.$CD,E%FG");

    const encoded = `postgresql://postgres:${encodeURIComponent("ab&/.$CD,E%FG")}@db.example.supabase.co:6543/postgres`;
    const parsedEncoded = parsePostgresUri(encoded);
    expect(parsedEncoded.port).toBe(6543);
    expect(parsedEncoded.password).toBe("ab&/.$CD,E%FG");
  });
});

describe("Feasible DSA Suite (Prefix Sums, Anomaly Z-Score, Min-Heap, RRF, Rate Limiter, Keyset Cursor)", () => {
  it("computes O(1) prefix-sum range queries and trailing burn rate", () => {
    const series = new PrefixSumSeries([
      { date: "2026-12-01", incomeMinor: 100000n, expenseMinor: 10000n },
      { date: "2026-12-02", incomeMinor: 0n, expenseMinor: 20000n },
      { date: "2026-12-03", incomeMinor: 50000n, expenseMinor: 30000n },
    ]);

    expect(series.rangeExpense(0, 2)).toBe(60000n);
    expect(series.rangeExpense(1, 2)).toBe(50000n);
    expect(series.rangeIncome(0, 2)).toBe(150000n);
    expect(series.trailingDailyBurnRate(3)).toBe(20000n);
  });

  it("detects sliding-window Z-score spending anomalies", () => {
    const days = [
      { date: "2026-12-01", incomeMinor: 0n, expenseMinor: 1000n },
      { date: "2026-12-02", incomeMinor: 0n, expenseMinor: 1100n },
      { date: "2026-12-03", incomeMinor: 0n, expenseMinor: 950n },
      { date: "2026-12-04", incomeMinor: 0n, expenseMinor: 1050n },
      { date: "2026-12-05", incomeMinor: 0n, expenseMinor: 1000n },
      { date: "2026-12-06", incomeMinor: 0n, expenseMinor: 980n },
      { date: "2026-12-07", incomeMinor: 0n, expenseMinor: 1020n },
      { date: "2026-12-08", incomeMinor: 0n, expenseMinor: 9500n }, // Huge spike!
    ];
    const anomalies = detectSpendingAnomalies(days, 7, 2.0);
    expect(anomalies).toHaveLength(1);
    expect(anomalies[0]?.date).toBe("2026-12-08");
    expect(anomalies[0]?.zScore).toBeGreaterThan(2.0);
  });

  it("selects Top-K items in O(N log K) via BoundedMinHeap", () => {
    const items = [
      { name: "A", val: 15 },
      { name: "B", val: 92 },
      { name: "C", val: 41 },
      { name: "D", val: 77 },
      { name: "E", val: 8 },
    ];
    const top2 = selectTopK(items, 2, (x) => x.val);
    expect(top2.map((x) => x.name)).toEqual(["B", "D"]);
  });

  it("fuses vector and FTS rankings via Reciprocal Rank Fusion (RRF)", () => {
    const vec = [
      { id: "doc-1", payload: "Doc 1", score: 0.91 },
      { id: "doc-2", payload: "Doc 2", score: 0.85 },
    ];
    const fts = [
      { id: "doc-2", payload: "Doc 2", score: 1.4 },
      { id: "doc-3", payload: "Doc 3", score: 0.9 },
    ];
    const fused = reciprocalRankFusion(vec, fts, 3, 60);
    // doc-2 appears in both rankings so it receives highest combined RRF score
    expect(fused[0]?.id).toBe("doc-2");
    expect(fused[0]?.vectorScore).toBe(0.85);
    expect(fused[0]?.ftsScore).toBe(1.4);
  });

  it("enforces sliding-window rate limits and keyset cursor round-trips", () => {
    const limiter = new SlidingWindowRateLimiter(2, 60_000);
    expect(limiter.consume("u1", 1000).allowed).toBe(true);
    expect(limiter.consume("u1", 2000).allowed).toBe(true);
    const blocked = limiter.consume("u1", 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    const cursor = {
      occurredAt: "2026-12-12",
      id: "15c32c21-89a4-4c8b-9124-5b1c7cb76a99",
    };
    expect(decodeKeysetCursor(encodeKeysetCursor(cursor))).toEqual(cursor);
  });
});

describe("Ethical AI PII Redaction Gate", () => {
  it("scrubs emails, phone numbers, Sri Lankan NICs, and card/account digits", () => {
    const raw =
      "Contact me at john.doe@gmail.com or +94 77 123 4567, NIC 981234567V, card 4532 8910 2233 4455.";
    const res = redactPii(raw);
    expect(res.redactedCount).toBe(4);
    expect(res.redactedText).not.toContain("john.doe@gmail.com");
    expect(res.redactedText).not.toContain("981234567V");
    expect(res.redactedText).not.toContain("4532 8910 2233 4455");
    expect(res.redactedText).toContain("[REDACTED_EMAIL]");
    expect(res.redactedText).toContain("[REDACTED_ID]");
    expect(res.redactedText).toContain("[REDACTED_ACCOUNT]");
  });
});

describe("Vercel Build-Time Import Safety (Lazy DB Singleton)", () => {
  it("imports /api/ai/advisor/route and /lib/db cleanly even when DBURI is empty at build time", async () => {
    const prevDbUri = process.env.DBURI;
    const prevDatabaseUrl = process.env.DATABASE_URL;
    const prevPostgresUrl = process.env.POSTGRES_URL;
    try {
      process.env.DBURI = "";
      delete process.env.DATABASE_URL;
      delete process.env.POSTGRES_URL;

      const dbModule = await import("@/lib/db");
      const advisorRoute = await import("@/app/api/ai/advisor/route");

      expect(dbModule.db).toBeDefined();
      expect(typeof dbModule.pgClient).toBe("function");
      expect(typeof advisorRoute.POST).toBe("function");
      expect(advisorRoute.maxDuration).toBe(30);
    } finally {
      if (prevDbUri !== undefined) process.env.DBURI = prevDbUri;
      if (prevDatabaseUrl !== undefined)
        process.env.DATABASE_URL = prevDatabaseUrl;
      if (prevPostgresUrl !== undefined)
        process.env.POSTGRES_URL = prevPostgresUrl;
    }
  });
});
