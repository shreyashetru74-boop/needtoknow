import type { DocType } from '../../types/schema';
export type Unit = 'money' | 'days' | 'weeks' | 'months';
export interface Clause { key: string; label: string; unit: Unit; re: RegExp }
const N = '[^\\d]{0,8}(\\d[\\d,]*)';
export const CLAUSES: Record<DocType, Clause[]> = {
  insurance: [
    { key: 'deductible', label: 'Annual family deductible', unit: 'money', re: new RegExp('deductible' + N, 'i') },
    { key: 'oop_max', label: 'Annual out-of-pocket maximum', unit: 'money', re: new RegExp('out-of-pocket maximum' + N, 'i') },
    { key: 'pcp_copay', label: 'Primary care visit copay', unit: 'money', re: new RegExp('primary care visit copay' + N, 'i') },
    { key: 'er_cost', label: 'Emergency room visit cost', unit: 'money', re: new RegExp('emergency room visit' + N, 'i') },
  ],
  lease: [
    { key: 'rent', label: 'Monthly rent', unit: 'money', re: new RegExp('monthly rent' + N, 'i') },
    { key: 'deposit', label: 'Security deposit', unit: 'money', re: new RegExp('security deposit' + N, 'i') },
    { key: 'late_fee', label: 'Late fee', unit: 'money', re: new RegExp('late fee' + N, 'i') },
    { key: 'notice', label: 'Early termination notice', unit: 'days', re: /(\d+)\s*days?\s*(?:written\s+)?notice/i },
  ],
  employment: [
    { key: 'salary', label: 'Base salary per year', unit: 'money', re: new RegExp('base salary' + N, 'i') },
    { key: 'probation', label: 'Probation period', unit: 'months', re: /probation[^\d]{0,8}(\d+)\s*months?/i },
    { key: 'notice_after', label: 'Notice period after probation', unit: 'weeks', re: /(\d+)\s*weeks?\s*after/i },
    { key: 'noncompete', label: 'Non-compete duration', unit: 'months', re: /non-compete[^\d]{0,8}(\d+)\s*months?/i },
    { key: 'vacation', label: 'Vacation days per year', unit: 'days', re: /vacation[^\d]{0,8}(\d+)\s*days?/i },
  ],
};
export const REGIONS: Record<string, { currency: string; test: RegExp }> = {
  'United States': { currency: 'USD', test: /united states|\bUSA?\b/i },
  Canada: { currency: 'CAD', test: /canada|ontario|toronto/i },
  'United Kingdom': { currency: 'GBP', test: /united kingdom|\bUK\b|england/i },
  India: { currency: 'INR', test: /india|bengaluru|mumbai/i },
  Australia: { currency: 'AUD', test: /australia/i },
};
export function detectRegion(text: string): string {
  return Object.keys(REGIONS).find((r) => REGIONS[r].test.test(text)) ?? 'United States';
}
// Deterministic, on-device extraction. Returns null when a clause is not found (never guesses).
export function extractValues(docType: DocType, text: string) {
  const t = text.replace(/\s+/g, ' ');
  return CLAUSES[docType].map((c) => {
    const m = t.match(c.re);
    const v = m ? parseFloat(m[1].replace(/,/g, '')) : NaN;
    return { clause: c, value: Number.isFinite(v) ? v : null };
  });
}
