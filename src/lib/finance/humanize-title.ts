/**
 * Deterministic cleanup for bank / Excel memo lines before optional AI polish.
 */

function titleCaseName(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      if (/^[A-Z]{2,4}$/.test(w)) return w; // keep NSB, CEB, etc.
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(" ");
}

export function humanizeImportTitle(raw: string): string {
  let s = raw.replace(/\s+/g, " ").trim();
  if (!s) return "Transaction";

  // Strip fee footnotes
  s = s.replace(/\s*\[incl\.\s*fee[^\]]*\]/gi, "");

  // Mobile reload Dialog …6714
  let m = s.match(/^Mobile reload\s+([A-Za-z0-9]+)/i);
  if (m) return `${titleCaseName(m[1]!)} reload`;

  // Credit card payment to Name (Bank…)
  m = s.match(/^Credit card payment(?:\s+to\s+([^(]+))?/i);
  if (m) {
    const who = m[1]?.trim();
    return who ? `Card payment · ${titleCaseName(who.split(/\s+/).slice(0, 2).join(" "))}` : "Card payment";
  }

  // Utility / CEB style
  if (/CEB|electricity|utility bill/i.test(s)) return "CEB / utility bill";

  // Transfer: NAME (Bank, a/c …) — note
  m = s.match(/^([A-Za-z0-9][A-Za-z0-9 .'-]{1,60}?)\s*\([^)]*(?:Bank|PLC|a\/c)[^)]*\)(?:\s*[—–-]\s*(.+))?$/i);
  if (m) {
    const who = titleCaseName(m[1]!.replace(/\s+/g, " "));
    const note = m[2]?.trim();
    if (note && note.length > 2 && note.length < 40) {
      return `${who} · ${note}`;
    }
    return `Transfer · ${who}`;
  }

  // Generic: drop masked account tails and ellipsis digits
  s = s.replace(/…\d+/g, "").replace(/\ba\/c\s*\.{0,3}\s*\d*/gi, "");
  s = s.replace(/\([^)]{0,80}\)/g, "").replace(/\s+/g, " ").trim();
  s = s.replace(/\s*[—–-]\s*$/g, "").trim();

  if (s.length > 48) {
    s = `${s.slice(0, 45).trim()}…`;
  }

  return s.length >= 2 ? s : "Transaction";
}
