import type { LeakMatch, ProtectedTerm } from '../../types/schema';

export function roundCurrencyAmounts(text: string): string {
  return text.replace(/([$₹€£])\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{2})?/g, (_, sym, numStr) => {
    const val = parseFloat(numStr.replace(/,/g, ''));
    if (isNaN(val) || val < 100) return `${sym}${numStr}`;
    const step = val >= 10000 ? 500 : 100;
    return `${sym}${(Math.round(val / step) * step).toLocaleString('en-US')}`;
  });
}

// Pure (no Firebase imports) so the evaluation script can run it directly.
export function deterministicGuard(query: string, terms: ProtectedTerm[], patterns: string[]) {
  const matches: LeakMatch[] = [];
  let sanitized = roundCurrencyAmounts(query);
  for (const pt of terms) {
    const escaped = pt.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'gi');
    if (re.test(sanitized)) {
      matches.push({ span: pt.term, reason: `Protected ${pt.kind} from document`, suggestedReplacement: `[${pt.kind.toUpperCase()}]` });
      sanitized = sanitized.replace(re, `[${pt.kind.toUpperCase()}]`);
    }
  }
  for (const p of patterns) {
    try {
      const re = new RegExp(p, 'gi');
      for (const m of sanitized.matchAll(re)) matches.push({ span: m[0], reason: 'Matched sensitive identifier pattern', suggestedReplacement: '[REDACTED]' });
      sanitized = sanitized.replace(re, '[REDACTED]');
    } catch { /* ignore malformed remote regex */ }
  }
  return { sanitized, matches };
}
