/**
 * Core Data Structures & Algorithms (DSA) for CashFlowMate v2:
 * 1. PrefixSumSeries — O(N) build, O(1) range queries & Sliding-Window Z-Score anomaly detection
 * 2. BoundedMinHeap — O(N log K) Top-K selection for spending categories & budget alerts
 * 3. Reciprocal Rank Fusion (RRF) — O(M log M) hybrid vector + full-text ranking for Small RAG
 * 4. SlidingWindowRateLimiter — O(1) amortized per-user token/window rate limiting
 * 5. Keyset Cursor Codec — O(log N) composite B-Tree cursor pagination
 */

export interface DailyCashflowPoint {
  date: string; // YYYY-MM-DD (sorted ascending)
  incomeMinor: bigint;
  expenseMinor: bigint;
}

export interface SpendingAnomaly {
  date: string;
  expenseMinor: bigint;
  rollingMeanMinor: bigint;
  zScore: number;
}

/**
 * Prefix-Sum array over chronologically ordered daily cashflow points.
 * Build time: O(N), Space: O(N), Arbitrary range query [startIdx..endIdx]: O(1).
 */
export class PrefixSumSeries {
  private readonly dates: string[];
  private readonly prefixIncome: bigint[];
  private readonly prefixExpense: bigint[];

  constructor(points: DailyCashflowPoint[]) {
    const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
    this.dates = sorted.map((p) => p.date);
    this.prefixIncome = new Array<bigint>(sorted.length + 1).fill(0n);
    this.prefixExpense = new Array<bigint>(sorted.length + 1).fill(0n);

    for (let i = 0; i < sorted.length; i++) {
      const pt = sorted[i]!;
      this.prefixIncome[i + 1] = this.prefixIncome[i]! + pt.incomeMinor;
      this.prefixExpense[i + 1] = this.prefixExpense[i]! + pt.expenseMinor;
    }
  }

  get length(): number {
    return this.dates.length;
  }

  /** O(1) inclusive index range sum for expenses */
  rangeExpense(startIdx: number, endIdx: number): bigint {
    if (this.dates.length === 0) return 0n;
    const l = Math.max(0, startIdx);
    const r = Math.min(this.dates.length - 1, endIdx);
    if (l > r) return 0n;
    return this.prefixExpense[r + 1]! - this.prefixExpense[l]!;
  }

  /** O(1) inclusive index range sum for income */
  rangeIncome(startIdx: number, endIdx: number): bigint {
    if (this.dates.length === 0) return 0n;
    const l = Math.max(0, startIdx);
    const r = Math.min(this.dates.length - 1, endIdx);
    if (l > r) return 0n;
    return this.prefixIncome[r + 1]! - this.prefixIncome[l]!;
  }

  /** O(1) trailing W-day average daily burn rate in minor units */
  trailingDailyBurnRate(windowDays: number): bigint {
    if (this.dates.length === 0 || windowDays <= 0) return 0n;
    const actualWindow = Math.min(windowDays, this.dates.length);
    const sum = this.rangeExpense(
      this.dates.length - actualWindow,
      this.dates.length - 1
    );
    return sum / BigInt(actualWindow);
  }
}

/**
 * Sliding-window Z-Score anomaly detector (O(N) single pass using running sum & sum of squares).
 * Flags days where spending spikes significantly above the preceding trailing window.
 */
export function detectSpendingAnomalies(
  points: DailyCashflowPoint[],
  windowSize = 7,
  zThreshold = 2.0
): SpendingAnomaly[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length <= windowSize) return [];

  const anomalies: SpendingAnomaly[] = [];
  let windowSum = 0;
  let windowSqSum = 0;

  for (let i = 0; i < sorted.length; i++) {
    const val = Number(sorted[i]!.expenseMinor);

    if (i >= windowSize) {
      const mean = windowSum / windowSize;
      const variance = Math.max(0, windowSqSum / windowSize - mean * mean);
      const stdDev = Math.sqrt(variance);

      if (val > 0 && stdDev > 0) {
        const z = (val - mean) / stdDev;
        if (z >= zThreshold && val > mean * 1.5) {
          anomalies.push({
            date: sorted[i]!.date,
            expenseMinor: sorted[i]!.expenseMinor,
            rollingMeanMinor: BigInt(Math.round(mean)),
            zScore: Math.round(z * 100) / 100,
          });
        }
      }

      const outgoing = Number(sorted[i - windowSize]!.expenseMinor);
      windowSum -= outgoing;
      windowSqSum -= outgoing * outgoing;
    }

    windowSum += val;
    windowSqSum += val * val;
  }

  return anomalies;
}

/**
 * Binary Min-Heap bounded to capacity K for O(N log K) Top-K selection.
 */
export class BoundedMinHeap<T> {
  private readonly heap: Array<{ item: T; score: number }> = [];

  constructor(private readonly capacity: number) {}

  push(item: T, score: number): void {
    if (this.capacity <= 0) return;

    if (this.heap.length < this.capacity) {
      this.heap.push({ item, score });
      this.bubbleUp(this.heap.length - 1);
    } else if (score > this.heap[0]!.score) {
      this.heap[0] = { item, score };
      this.sinkDown(0);
    }
  }

  toSortedDesc(): T[] {
    return [...this.heap]
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.item);
  }

  private bubbleUp(index: number): void {
    let idx = index;
    while (idx > 0) {
      const parentIdx = (idx - 1) >> 1;
      if (this.heap[parentIdx]!.score <= this.heap[idx]!.score) break;
      const tmp = this.heap[parentIdx]!;
      this.heap[parentIdx] = this.heap[idx]!;
      this.heap[idx] = tmp;
      idx = parentIdx;
    }
  }

  private sinkDown(index: number): void {
    let idx = index;
    const len = this.heap.length;
    while (true) {
      const left = idx * 2 + 1;
      const right = idx * 2 + 2;
      let smallest = idx;

      if (left < len && this.heap[left]!.score < this.heap[smallest]!.score) {
        smallest = left;
      }
      if (right < len && this.heap[right]!.score < this.heap[smallest]!.score) {
        smallest = right;
      }
      if (smallest === idx) break;

      const tmp = this.heap[idx]!;
      this.heap[idx] = this.heap[smallest]!;
      this.heap[smallest] = tmp;
      idx = smallest;
    }
  }
}

export function selectTopK<T>(
  items: readonly T[],
  k: number,
  scoreFn: (item: T) => number
): T[] {
  const heap = new BoundedMinHeap<T>(k);
  for (const item of items) {
    heap.push(item, scoreFn(item));
  }
  return heap.toSortedDesc();
}

export interface RankedCandidate<T> {
  id: string;
  payload: T;
  score: number;
}

export interface RrfFusedItem<T> {
  id: string;
  payload: T;
  vectorScore: number | null;
  ftsScore: number | null;
  rrfScore: number;
}

/**
 * Reciprocal Rank Fusion (RRF): score(d) = sum(1 / (k + rank_i(d)))
 * Combines semantic pgvector similarity rankings with lexical PostgreSQL full-text rankings.
 */
export function reciprocalRankFusion<T>(
  vectorResults: readonly RankedCandidate<T>[],
  ftsResults: readonly RankedCandidate<T>[],
  topK = 5,
  rrfConstant = 60
): RrfFusedItem<T>[] {
  const map = new Map<
    string,
    {
      payload: T;
      vectorScore: number | null;
      ftsScore: number | null;
      rrfScore: number;
    }
  >();

  vectorResults.forEach((entry, index) => {
    const rank = index + 1;
    const contribution = 1 / (rrfConstant + rank);
    map.set(entry.id, {
      payload: entry.payload,
      vectorScore: entry.score,
      ftsScore: null,
      rrfScore: contribution,
    });
  });

  ftsResults.forEach((entry, index) => {
    const rank = index + 1;
    const contribution = 1 / (rrfConstant + rank);
    const existing = map.get(entry.id);
    if (existing) {
      existing.ftsScore = entry.score;
      existing.rrfScore += contribution;
    } else {
      map.set(entry.id, {
        payload: entry.payload,
        vectorScore: null,
        ftsScore: entry.score,
        rrfScore: contribution,
      });
    }
  });

  return selectTopK(
    Array.from(map.entries()).map(([id, v]) => ({
      id,
      payload: v.payload,
      vectorScore: v.vectorScore,
      ftsScore: v.ftsScore,
      rrfScore: Math.round(v.rrfScore * 1_000_000) / 1_000_000,
    })),
    topK,
    (item) => item.rrfScore
  );
}

/**
 * Sliding-window per-key rate limiter (O(1) amortized cleanup).
 */
export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number
  ) {}

  consume(
    key: string,
    nowMs = Date.now()
  ): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
    const cutoff = nowMs - this.windowMs;
    const bucket = this.hits.get(key) ?? [];

    let firstValidIdx = 0;
    while (firstValidIdx < bucket.length && bucket[firstValidIdx]! <= cutoff) {
      firstValidIdx++;
    }
    const active = firstValidIdx > 0 ? bucket.slice(firstValidIdx) : bucket;

    if (active.length >= this.maxRequests) {
      this.hits.set(key, active);
      const oldest = active[0] ?? nowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + this.windowMs - nowMs) / 1000)
      );
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    active.push(nowMs);
    this.hits.set(key, active);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      retryAfterSeconds: 0,
    };
  }
}

export interface KeysetCursor {
  occurredAt: string; // YYYY-MM-DD
  id: string; // UUID
}

export function encodeKeysetCursor(cursor: KeysetCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeKeysetCursor(encoded: string): KeysetCursor | null {
  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<KeysetCursor>;
    if (
      typeof decoded.occurredAt === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(decoded.occurredAt) &&
      typeof decoded.id === "string" &&
      /^[0-9a-fA-F-]{36}$/.test(decoded.id)
    ) {
      return { occurredAt: decoded.occurredAt, id: decoded.id };
    }
    return null;
  } catch {
    return null;
  }
}
