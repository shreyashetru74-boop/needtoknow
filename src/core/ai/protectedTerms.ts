import type { ProtectedTerm } from '../../types/schema';
import type { ExtractedPage } from '../pdf/extractor';

const W = "[A-Z][A-Za-z0-9&'-]*";
// Heuristic, label-based extraction. Works best when labels are followed by punctuation or a line break.
const LABELS: Array<{ regex: RegExp; kind: ProtectedTerm['kind'] }> = [
  { regex: /(?:Insured|Policyholder|Tenant|Employee|Member|Subscriber|Lessee|Name)\s*:\s*([A-Z][a-z]+ [A-Z][a-z]+)/g, kind: 'name' },
  { regex: new RegExp(`(?:Employer|Landlord|Company|Carrier|Plan Sponsor)\\s*:\\s*(${W}(?: (?:${W}|&|of|and)){0,4})`, 'g'), kind: 'org' },
  { regex: /(?:Policy|Member|Account|Employee|Lease)\s*(?:No\.?|Number|ID|#)\s*:?\s*((?=[A-Z0-9-]*\d)[A-Z0-9-]{5,20})/g, kind: 'id' },
  { regex: /(?:Address|Premises)\s*:\s*(\d{1,5} [A-Za-z0-9.,' ]{5,50})/g, kind: 'address' },
];

export function extractProtectedTerms(docId: string, pages: ExtractedPage[]): ProtectedTerm[] {
  const fullText = pages.map((p) => p.text).join('\n');
  const seen = new Set<string>();
  const terms: ProtectedTerm[] = [];
  const add = (raw: string, kind: ProtectedTerm['kind']) => {
    const t = raw.trim().replace(/[.,;]+$/, '');
    if (t.length < 3 || seen.has(t.toLowerCase())) return;
    seen.add(t.toLowerCase());
    terms.push({ id: `${docId}_pt_${terms.length}`, docId, term: t, kind });
  };
  for (const { regex, kind } of LABELS) {
    for (const m of fullText.matchAll(regex)) {
      add(m[1], kind);
      if (kind === 'address') add(m[1].split(',')[0], kind); // street line alone, e.g. "214 Maple Street"
    }
  }
  return terms;
}
