import { getLocalLeakAuditModel } from '../../config/aiModels';
import { getRemoteConfigValues } from '../../config/firebase';
import { LeakAuditResult, ProtectedTerm } from '../../types/schema';
import { deterministicGuard, roundCurrencyAmounts } from './deterministicGuard';
import { DEFAULT_LEAK_PATTERNS } from './patterns';
import { parseJsonLoose } from './json';

export { roundCurrencyAmounts };

// Fail closed: any deterministic hit, any audit flag, or any audit error blocks the cloud call until the user approves.
export async function runFailClosedLeakGuard(outgoingQuery: string, protectedTerms: ProtectedTerm[], useLocalModelAudit = true): Promise<LeakAuditResult> {
  const { regexPatterns } = getRemoteConfigValues();
  const { sanitized: base, matches } = deterministicGuard(outgoingQuery, protectedTerms, regexPatterns.length ? regexPatterns : DEFAULT_LEAK_PATTERNS);
  let sanitized = base;

  if (useLocalModelAudit && matches.length === 0) {
    try {
      const res = await getLocalLeakAuditModel().generateContent(
        `Does this sentence contain a personal name, a specific employer or landlord name, a street address, or an account/policy ID? Generalized currency amounts and countries or states are allowed.\nSentence: "${sanitized}"\nReply with ONLY JSON: {"containsPII": boolean, "flaggedSpans": string[]}`
      );
      const parsed = parseJsonLoose<{ containsPII?: boolean; flaggedSpans?: string[] }>(res.response.text());
      if (parsed.containsPII) {
        const spans = (parsed.flaggedSpans ?? []).filter(Boolean);
        if (!spans.length) matches.push({ span: outgoingQuery, reason: 'On-device audit flagged personal details', suggestedReplacement: sanitized });
        for (const span of spans) {
          matches.push({ span, reason: 'Flagged by on-device PII audit', suggestedReplacement: '[REDACTED]' });
          sanitized = sanitized.split(span).join('[REDACTED]');
        }
      }
    } catch {
      matches.push({ span: outgoingQuery, reason: 'On-device audit unavailable; manual approval required', suggestedReplacement: sanitized });
    }
  }
  return { safe: matches.length === 0, sanitizedQuery: sanitized, matches };
}
