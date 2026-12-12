export const SUPPORTED_CURRENCIES = [
  { code: "LKR", symbol: "Rs.", label: "Sri Lankan Rupee (LKR)" },
  { code: "USD", symbol: "$", label: "US Dollar (USD)" },
  { code: "EUR", symbol: "€", label: "Euro (EUR)" },
  { code: "GBP", symbol: "£", label: "British Pound (GBP)" },
  { code: "INR", symbol: "₹", label: "Indian Rupee (INR)" },
  { code: "AUD", symbol: "A$", label: "Australian Dollar (AUD)" },
] as const;

/**
 * Deterministic string-based parser from major currency units (e.g. "1250.75")
 * into minor units (cents / satha as BigInt: 125075n) without IEEE-754 float drift.
 */
export function parseMajorToMinor(raw: string | number): bigint {
  const cleaned = String(raw)
    .trim()
    .replace(/,/g, "")
    .replace(/^[^0-9+-]+/, "");

  if (!/^[+-]?\d+(?:\.\d{1,4})?$/.test(cleaned)) {
    throw new Error(`Invalid monetary amount: "${raw}"`);
  }

  const isNegative = cleaned.startsWith("-");
  const unsigned = cleaned.replace(/^[+-]/, "");
  const [wholePart = "0", fracPart = ""] = unsigned.split(".");

  // Pad to 3 fractional digits so we can perform exact half-up rounding to 2 decimal places
  const frac3 = (fracPart + "000").slice(0, 3);
  const cents = BigInt(frac3.slice(0, 2));
  const roundDigit = Number(frac3[2] ?? "0");
  const roundedCents = roundDigit >= 5 ? cents + 1n : cents;

  const totalMinor = BigInt(wholePart) * 100n + roundedCents;
  return isNegative ? -totalMinor : totalMinor;
}

/**
 * Formats minor units (BigInt) back into a normalized 2-decimal string (e.g. "1250.75").
 */
export function minorToMajorString(minor: bigint): string {
  const isNegative = minor < 0n;
  const abs = isNegative ? -minor : minor;
  const whole = abs / 100n;
  const cents = abs % 100n;
  const formatted = `${whole.toString()}.${cents.toString().padStart(2, "0")}`;
  return isNegative ? `-${formatted}` : formatted;
}

/**
 * Converts minor units to a display-ready localized currency string.
 */
export function formatCurrency(
  minor: bigint | number,
  currency = "LKR",
  options?: { compact?: boolean; signed?: boolean }
): string {
  const valueBig = typeof minor === "bigint" ? minor : BigInt(Math.trunc(minor));
  const majorNum = Number(valueBig) / 100;

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency.toUpperCase(),
      notation: options?.compact ? "compact" : "standard",
      signDisplay: options?.signed ? "exceptZero" : "auto",
      minimumFractionDigits: options?.compact ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(majorNum);
  } catch {
    return `${currency.toUpperCase()} ${minorToMajorString(valueBig)}`;
  }
}

/**
 * Exact integer basis-points calculation (e.g. 2500 bps = 25.00%) with half-up rounding.
 */
export function computeBasisPointsMinor(
  amountMinor: bigint,
  rateBps: number
): bigint {
  if (rateBps <= 0 || amountMinor === 0n) return 0n;
  const bps = BigInt(Math.max(0, Math.min(10000, Math.trunc(rateBps))));
  return (amountMinor * bps + 5000n) / 10000n;
}

/**
 * Safe percentage calculation (0..999) from BigInt numerator and denominator.
 */
export function computeUtilizationPct(
  spentMinor: bigint,
  limitMinor: bigint
): number {
  if (limitMinor <= 0n || spentMinor <= 0n) return 0;
  const pctTimes10 = Number(
    (spentMinor * 1000n + limitMinor / 2n) / limitMinor
  );
  return Math.max(0, pctTimes10 / 10);
}
