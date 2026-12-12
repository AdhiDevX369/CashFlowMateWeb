export interface PiiRedactionResult {
  redactedText: string;
  redactedCount: number;
  piiTypes: string[];
}

const PII_PATTERNS: Array<{
  type: string;
  regex: RegExp;
  replacement: string;
}> = [
  {
    type: "email",
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: "[REDACTED_EMAIL]",
  },
  {
    type: "card_or_account",
    // Matches 12-19 digit card/account numbers with optional spaces or hyphens
    regex: /\b(?:\d[ -]*?){12,19}\b/g,
    replacement: "[REDACTED_ACCOUNT]",
  },
  {
    type: "nic_id",
    // Matches Sri Lankan old NIC (9 digits + V/X) and 12-digit NIC / SSN patterns
    regex: /\b(?:\d{9}[vVxX]|\d{3}-\d{2}-\d{4})\b/g,
    replacement: "[REDACTED_ID]",
  },
  {
    type: "phone",
    // Matches international (+94...) and local 10-digit mobile/landline patterns
    regex: /(?:\+\d{1,3}[\s-]?)?(?:\(?\d{2,3}\)?[\s-]?)\d{3}[\s-]?\d{4}\b/g,
    replacement: "[REDACTED_PHONE]",
  },
];

/**
 * Ethical AI Privacy Gate:
 * Deterministically strips PII (emails, phone numbers, NIC/SSN IDs, bank/card numbers)
 * before any user prompt or note is embedded or transmitted to OpenRouter.
 */
export function redactPii(input: string): PiiRedactionResult {
  let text = input;
  let count = 0;
  const detectedTypes = new Set<string>();

  for (const rule of PII_PATTERNS) {
    text = text.replace(rule.regex, () => {
      count += 1;
      detectedTypes.add(rule.type);
      return rule.replacement;
    });
  }

  return {
    redactedText: text,
    redactedCount: count,
    piiTypes: Array.from(detectedTypes),
  };
}
