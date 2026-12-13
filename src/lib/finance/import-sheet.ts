/**
 * Client-safe spreadsheet → transaction drafts.
 * Supports CashFlowMate export CSV and multi-sheet expense workbooks
 * (Bank transfers + Subscriptions + month tabs).
 */

import { humanizeImportTitle } from "./humanize-title";

export interface ImportDraft {
  row: number;
  title: string;
  /** Original spreadsheet memo (used for AI polish + dedupe). */
  rawTitle?: string;
  description: string;
  amountMajor: string;
  kind: "income" | "expense";
  categoryName: string;
  occurredAt: string;
  source?: string;
  error?: string;
}

const DATE_KEYS = [
  "date",
  "date (asia/colombo)",
  "occurred",
  "occurredat",
  "transactiondate",
  "txn date",
  "posted",
  "value date",
  "දිනය",
];
const TITLE_KEYS = [
  "title",
  "recipient or description",
  "recipient",
  "particulars",
  "narration",
  "merchant",
  "payee",
  "service",
  "name",
];
const DESCRIPTION_KEYS = [
  "description",
  "details",
  "memo",
  "note",
  "notes",
  "source email subject",
  "reference",
  "විස්තරය",
];
const AMOUNT_KEYS = [
  "amount (lkr)",
  "charge (lkr)",
  "monthly cost (lkr)",
  "amount",
  "amt",
  "value",
  "price",
  "මුදල",
  "sum",
];
const DEBIT_KEYS = ["debit", "withdrawal", "outflow", "spent"];
const CREDIT_KEYS = ["credit", "deposit", "inflow", "received"];
const KIND_KEYS = ["kind", "type", "flow", "transaction type", "dr/cr"];
const CATEGORY_KEYS = ["category", "cat", "tag", "කාණ්ඩය"];
const CURRENCY_KEYS = ["currency"];
const SKIP_SHEETS = /^(summary|monthly calendar)$/i;

/** Map workbook categories onto CashFlowMate defaults when possible. */
export const CATEGORY_ALIASES: Record<string, string> = {
  entertainment: "Entertainment & Leisure",
  transport: "Transportation",
  transportation: "Transportation",
  "cloud & storage": "Work & Equipment",
  "ai tools": "Work & Equipment",
  design: "Work & Equipment",
  domain: "Work & Equipment",
  utilities: "Housing & Utilities",
  "utility bill": "Housing & Utilities",
  "mobile reload": "Transportation",
  "credit card payment": "Housing & Utilities",
  "bank transfer": "Freelance & Business",
  "transfer out": "Freelance & Business",
  "transfer in": "Freelance & Business",
};

function normKey(k: string): string {
  return k
    .trim()
    .toLowerCase()
    .replace(/[_./\\-]+/g, " ")
    .replace(/\s+/g, " ");
}

function pickCol(headers: string[], candidates: string[]): number {
  const normalized = headers.map(normKey);
  for (const cand of candidates) {
    const exact = normalized.findIndex((h) => h === cand);
    if (exact >= 0) return exact;
  }
  for (const cand of candidates) {
    const soft = normalized.findIndex(
      (h) => h.includes(cand) || (cand.length >= 4 && cand.includes(h))
    );
    if (soft >= 0) return soft;
  }
  return -1;
}

function scoreHeaderRow(cells: unknown[]): number {
  const keys = cells.map((c) => normKey(String(c ?? "")));
  let score = 0;
  if (keys.some((k) => k.includes("date"))) score += 3;
  if (
    keys.some(
      (k) =>
        k === "amount" ||
        k.includes("amount") ||
        k.includes("charge") ||
        k === "price"
    )
  )
    score += 3;
  if (
    keys.some(
      (k) =>
        k.includes("title") ||
        k.includes("recipient") ||
        k.includes("particular") ||
        k === "service" ||
        k.includes("description")
    )
  )
    score += 2;
  if (keys.some((k) => k === "type" || k === "kind" || k === "category"))
    score += 1;
  if (keys.some((k) => k.includes("currency") || k.includes("billing")))
    score += 1;
  return score;
}

/** Find the best header row in a sheet (titles/notes often sit above). */
export function findHeaderRowIndex(matrix: unknown[][]): number {
  const limit = Math.min(matrix.length, 25);
  let bestIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < limit; i++) {
    const score = scoreHeaderRow(matrix[i] ?? []);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestScore >= 3 ? bestIdx : 0;
}

function parseExcelDate(raw: unknown): string | null {
  if (raw == null || raw === "") return null;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }

  if (typeof raw === "number" && Number.isFinite(raw)) {
    const utc = Math.round((raw - 25569) * 86400 * 1000);
    const d = new Date(utc);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }

  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);

  const iso = Date.parse(s);
  if (!Number.isNaN(iso)) return new Date(iso).toISOString().slice(0, 10);

  const dmy = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1]!.padStart(2, "0");
    const month = dmy[2]!.padStart(2, "0");
    let year = dmy[3]!;
    if (year.length === 2) year = `20${year}`;
    return `${year}-${month}-${day}`;
  }

  return null;
}

function parseAmountCell(raw: unknown): { abs: string; negative: boolean } | null {
  if (raw == null || raw === "") return null;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const negative = raw < 0;
    const absNum = Math.abs(raw);
    if (!(absNum > 0)) return null;
    const abs = absNum.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
    return { abs, negative };
  }

  let s = String(raw).trim();
  if (!s || /^[-–—]$/.test(s)) return null;

  const parenNeg = /^\(.*\)$/.test(s);
  s = s.replace(/[()]/g, "").replace(/,/g, "").replace(/[^\d.\-+]/g, "");
  if (!s || s === "-" || s === "+") return null;

  const negative = parenNeg || s.startsWith("-");
  const unsigned = s.replace(/^[+-]/, "");
  if (!/^\d+(?:\.\d{1,4})?$/.test(unsigned)) return null;
  if (!(Number(unsigned) > 0)) return null;

  const abs = unsigned.includes(".")
    ? Number(unsigned).toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1")
    : unsigned;
  return { abs, negative };
}

function inferKind(raw: unknown, amountNegative: boolean): "income" | "expense" {
  const s = String(raw ?? "")
    .trim()
    .toLowerCase();
  // Debit / card payments first (avoid "credit" inside "credit card")
  if (
    /transfer\s*out|debit|expense|withdrawal|spent|utility|reload|වියදම|credit\s*card/.test(
      s
    )
  ) {
    return "expense";
  }
  if (
    /transfer\s*in|transfers\s*in|\bincome\b|^\s*credit\s*$|deposit|received|ආදායම/.test(
      s
    )
  ) {
    return "income";
  }
  return amountNegative ? "expense" : "expense";
}

function categoryFromType(typeRaw: string, explicit: string): string {
  if (explicit.trim()) return explicit.trim().slice(0, 50);
  const s = typeRaw.toLowerCase();
  if (s.includes("mobile reload")) return "Mobile reload";
  if (s.includes("credit card")) return "Credit card payment";
  if (s.includes("utility")) return "Utilities";
  if (s.includes("transfer out")) return "Bank transfer";
  if (s.includes("transfer in")) return "Bank transfer";
  return typeRaw.trim().slice(0, 50);
}

function resolveAlias(name: string): string {
  const key = name.trim().toLowerCase();
  return CATEGORY_ALIASES[key] || name.trim();
}

function cell(row: unknown[], idx: number): unknown {
  return idx >= 0 ? row[idx] : undefined;
}

function isJunkRow(title: string, dateRaw: unknown): boolean {
  const t = title.toLowerCase();
  if (!title || title.length < 2) return true;
  if (/^subtotal|^total|^month\b|^a\.|^b\./i.test(title)) return true;
  if (typeof dateRaw === "string" && /^month$/i.test(dateRaw.trim())) return true;
  return false;
}

export function rowsFromMatrix(
  matrix: unknown[][],
  opts?: { source?: string; startRow?: number }
): ImportDraft[] {
  if (matrix.length < 2) return [];

  const headerIdx =
    opts?.startRow ?? findHeaderRowIndex(matrix);
  const headerRow = (matrix[headerIdx] ?? []).map((c) => String(c ?? ""));
  if (scoreHeaderRow(headerRow) < 4) return [];

  const dateIdx = pickCol(headerRow, DATE_KEYS);
  const titleIdx = pickCol(headerRow, TITLE_KEYS);
  const descIdx = pickCol(headerRow, DESCRIPTION_KEYS);
  const amountIdx = pickCol(headerRow, AMOUNT_KEYS);
  const debitIdx = pickCol(headerRow, DEBIT_KEYS);
  const creditIdx = pickCol(headerRow, CREDIT_KEYS);
  const kindIdx = pickCol(headerRow, KIND_KEYS);
  const categoryIdx = pickCol(headerRow, CATEGORY_KEYS);

  const safeDescIdx = descIdx === titleIdx ? -1 : descIdx;
  const effectiveTitleIdx =
    titleIdx >= 0
      ? titleIdx
      : pickCol(headerRow, [...TITLE_KEYS, ...DESCRIPTION_KEYS]);

  const drafts: ImportDraft[] = [];
  const source = opts?.source;

  for (let i = headerIdx + 1; i < matrix.length; i++) {
    const row = matrix[i] ?? [];
    if (row.every((c) => c == null || String(c).trim() === "")) continue;

    const dateRaw = cell(row, dateIdx);
    const titleRaw = String(cell(row, effectiveTitleIdx) ?? "").trim();
    if (isJunkRow(titleRaw, dateRaw)) continue;

    const occurredAt = parseExcelDate(dateRaw);
    if (!occurredAt && dateIdx >= 0) continue;

    const title =
      titleRaw.length >= 2 ? titleRaw.slice(0, 120) : `Import row ${i + 1}`;

    const description = String(cell(row, safeDescIdx) ?? "")
      .trim()
      .slice(0, 500);

    let amountMajor = "";
    let kind: "income" | "expense" = "expense";

    const debit = parseAmountCell(cell(row, debitIdx));
    const credit = parseAmountCell(cell(row, creditIdx));
    const amount = parseAmountCell(cell(row, amountIdx));

    if (debit && Number(debit.abs) > 0) {
      amountMajor = debit.abs;
      kind = "expense";
    } else if (credit && Number(credit.abs) > 0) {
      amountMajor = credit.abs;
      kind = "income";
    } else if (amount) {
      amountMajor = amount.abs;
      kind =
        kindIdx >= 0
          ? inferKind(cell(row, kindIdx), amount.negative)
          : "expense";
    } else {
      continue;
    }

    const typeRaw = String(cell(row, kindIdx) ?? "");
    const explicitCat = String(cell(row, categoryIdx) ?? "");
    const categoryName = resolveAlias(categoryFromType(typeRaw, explicitCat));

    let error: string | undefined;
    if (!amountMajor) error = "Missing amount";
    else if (!occurredAt || !/^\d{4}-\d{2}-\d{2}$/.test(occurredAt))
      error = "Bad date";

    const readable = humanizeImportTitle(title);
    drafts.push({
      row: i + 1,
      title: readable,
      rawTitle: title,
      description:
        description ||
        (readable !== title ? title.slice(0, 500) : ""),
      amountMajor,
      kind,
      categoryName,
      occurredAt: occurredAt || new Date().toISOString().slice(0, 10),
      source,
      error,
    });
  }

  return drafts;
}

function parseRenewalDay(raw: string): number | null {
  const s = raw.trim().toLowerCase();
  const m = s.match(/(\d{1,2})/);
  if (!m) return null;
  const day = Number(m[1]);
  if (day < 1 || day > 28) return null;
  return day;
}

function monthsFromSheetNames(names: string[]): Array<{ y: number; m: number }> {
  const out: Array<{ y: number; m: number }> = [];
  const map: Record<string, number> = {
    jan: 0,
    january: 0,
    feb: 1,
    february: 1,
    mar: 2,
    march: 2,
    apr: 3,
    april: 3,
    may: 4,
    jun: 5,
    june: 5,
    jul: 6,
    july: 6,
    aug: 7,
    august: 7,
    sep: 8,
    sept: 8,
    september: 8,
    oct: 9,
    october: 9,
    nov: 10,
    november: 10,
    dec: 11,
    december: 11,
  };
  for (const name of names) {
    const m = name.trim().match(/^([A-Za-z]+)\s+(\d{4})$/);
    if (!m) continue;
    const mi = map[m[1]!.toLowerCase()];
    if (mi == null) continue;
    out.push({ y: Number(m[2]), m: mi });
  }
  return out;
}

function readUsdRate(matrix: unknown[][]): number {
  for (let i = 0; i < Math.min(matrix.length, 12); i++) {
    const row = matrix[i] ?? [];
    const label = normKey(String(row[0] ?? ""));
    if (label.includes("usd") && label.includes("lkr")) {
      const n = Number(row[2]);
      if (Number.isFinite(n) && n > 0) return n;
    }
    for (const cellVal of row) {
      if (typeof cellVal === "number" && cellVal > 50 && cellVal < 1000) {
        // likely rate cell near label
        if (label.includes("exchange") || label.includes("usd")) return cellVal;
      }
    }
  }
  // common fallback scan for C4-style value
  for (let i = 0; i < Math.min(matrix.length, 8); i++) {
    const v = matrix[i]?.[2];
    if (typeof v === "number" && v > 100 && v < 600) return v;
  }
  return 333;
}

function expandSubscriptions(
  matrix: unknown[][],
  months: Array<{ y: number; m: number }>,
  usdRate: number
): ImportDraft[] {
  const headerIdx = findHeaderRowIndex(matrix);
  const header = (matrix[headerIdx] ?? []).map((c) => String(c ?? ""));
  if (!header.some((h) => /service/i.test(h))) return [];

  const serviceIdx = pickCol(header, ["service", "title", "name"]);
  const catIdx = pickCol(header, CATEGORY_KEYS);
  const cycleIdx = pickCol(header, ["billing cycle", "cycle"]);
  const renewalIdx = pickCol(header, ["renewal day", "renewal"]);
  const currencyIdx = pickCol(header, CURRENCY_KEYS);
  const priceIdx = pickCol(header, ["price", "amount"]);
  const activeIdx = pickCol(header, ["active from", "active"]);
  const notesIdx = pickCol(header, DESCRIPTION_KEYS);

  if (serviceIdx < 0 || priceIdx < 0) return [];

  const drafts: ImportDraft[] = [];
  let rowCounter = 10_000;

  for (let i = headerIdx + 1; i < matrix.length; i++) {
    const row = matrix[i] ?? [];
    const service = String(cell(row, serviceIdx) ?? "").trim();
    if (!service || /^total|^subtotal/i.test(service)) continue;

    const price = parseAmountCell(cell(row, priceIdx));
    if (!price) continue;

    const currency = String(cell(row, currencyIdx) ?? "LKR")
      .trim()
      .toUpperCase();
    const lkr =
      currency === "USD" ? Number(price.abs) * usdRate : Number(price.abs);
    if (!(lkr > 0)) continue;

    const amountMajor = lkr.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
    const cycle = String(cell(row, cycleIdx) ?? "Monthly").toLowerCase();
    const renewalDay = parseRenewalDay(String(cell(row, renewalIdx) ?? "1")) ?? 1;
    const activeFrom = String(cell(row, activeIdx) ?? "").toLowerCase();
    const categoryName = resolveAlias(String(cell(row, catIdx) ?? "Subscriptions"));
    const notes = String(cell(row, notesIdx) ?? "").trim();

    const targetMonths =
      cycle.includes("year")
        ? months.filter((mo) => {
            // yearly Namecheap-style: only September unless Active from says otherwise
            if (activeFrom.includes("sept")) return mo.m === 8;
            const ren = String(cell(row, renewalIdx) ?? "").toLowerCase();
            if (ren.includes("sept")) return mo.m === 8;
            return mo.m === 8;
          })
        : months.filter((mo) => {
            if (!activeFrom || activeFrom.includes("all")) return true;
            // "Nov 2026" → from that month onward
            const am = activeFrom.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})/);
            if (!am) return true;
            const map: Record<string, number> = {
              jan: 0,
              feb: 1,
              mar: 2,
              apr: 3,
              may: 4,
              jun: 5,
              jul: 6,
              aug: 7,
              sep: 8,
              oct: 9,
              nov: 10,
              dec: 11,
            };
            const startM = map[am[1]!.slice(0, 3)] ?? 0;
            const startY = Number(am[2]);
            return mo.y > startY || (mo.y === startY && mo.m >= startM);
          });

    for (const mo of targetMonths) {
      const occurredAt = `${mo.y}-${String(mo.m + 1).padStart(2, "0")}-${String(renewalDay).padStart(2, "0")}`;
      const readable = humanizeImportTitle(service).slice(0, 120);
      drafts.push({
        row: rowCounter++,
        title: readable,
        rawTitle: service,
        description: notes.slice(0, 500),
        amountMajor,
        kind: "expense",
        categoryName,
        occurredAt,
        source: "Subscriptions",
      });
    }
  }

  return drafts;
}

function dedupeDrafts(drafts: ImportDraft[]): ImportDraft[] {
  const seen = new Set<string>();
  const out: ImportDraft[] = [];
  for (const d of drafts) {
    if (d.error) {
      out.push(d);
      continue;
    }
    const key = [
      d.occurredAt,
      d.title.toLowerCase(),
      d.kind,
      d.amountMajor,
      d.categoryName.toLowerCase(),
    ].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(d);
  }
  return out;
}

/**
 * Parse a whole workbook (or a single CSV matrix under sheet name "Sheet1").
 */
export function workbookToDrafts(
  sheets: Record<string, unknown[][]>
): ImportDraft[] {
  const names = Object.keys(sheets);
  const months = monthsFromSheetNames(names);
  const fallbackMonths =
    months.length > 0
      ? months
      : [
          { y: 2026, m: 8 },
          { y: 2026, m: 9 },
          { y: 2026, m: 10 },
          { y: 2026, m: 11 },
        ];

  const all: ImportDraft[] = [];

  // Prefer the consolidated Bank transfers ledger
  for (const name of names) {
    if (SKIP_SHEETS.test(name)) continue;
    const matrix = sheets[name];
    if (!matrix) continue;

    if (/bank\s*transfer/i.test(name)) {
      all.push(...rowsFromMatrix(matrix, { source: name }));
      continue;
    }
  }

  // Subscriptions master → monthly charges (formulas on month tabs are often blank)
  const subSheet = names.find((n) => /subscription/i.test(n));
  if (subSheet && sheets[subSheet]) {
    const rate = readUsdRate(sheets[subSheet]!);
    all.push(
      ...expandSubscriptions(sheets[subSheet]!, fallbackMonths, rate)
    );
  }

  // Month tabs / other sheets — only rows with concrete dates+amounts
  for (const name of names) {
    if (SKIP_SHEETS.test(name)) continue;
    if (/bank\s*transfer/i.test(name)) continue;
    if (/subscription/i.test(name)) continue;
    const matrix = sheets[name];
    if (!matrix) continue;
    all.push(...rowsFromMatrix(matrix, { source: name }));
  }

  // Single-sheet / CSV fallback if nothing matched
  if (all.length === 0) {
    for (const name of names) {
      const matrix = sheets[name];
      if (!matrix) continue;
      all.push(...rowsFromMatrix(matrix, { source: name }));
    }
  }

  return dedupeDrafts(all).slice(0, 500);
}

export function matrixFromCsv(text: string): unknown[][] {
  const rows: string[][] = [];
  let cur: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cur.push(field);
      field = "";
    } else if (ch === "\n") {
      cur.push(field);
      rows.push(cur);
      cur = [];
      field = "";
    } else if (ch === "\r") {
      // skip
    } else {
      field += ch;
    }
  }
  if (field.length || cur.length) {
    cur.push(field);
    rows.push(cur);
  }
  return rows;
}
