import { getCloudJsonModel } from '../../config/aiModels';
import { parseJsonLoose } from '../ai/json';
import { Clause, REGIONS } from './clauses';
import { setLastPayload } from '../payload';
import type { Range } from './verdict';
export { verdictOf } from './verdict';
export type { Range };
// The cloud receives ONLY the region, document type and clause names. No values, no document text.
export async function fetchBenchmarks(docType: string, region: string, clauses: Clause[]): Promise<Record<string, Range>> {
  const list = clauses.map((c) => ({ key: c.key, label: c.label, unit: c.unit === 'money' ? REGIONS[region].currency : c.unit }));
  const prompt = `Region: ${region}. Document type: ${docType}. For each clause give an estimated typical market range as the 10th, 50th and 90th percentile, in the stated unit.\nClauses: ${JSON.stringify(list)}\nReturn ONLY JSON: {"metrics":[{"key":string,"p10":number,"p50":number,"p90":number}]}. These are rough estimates.`;
  setLastPayload('Fairness Scorecard request', prompt);
  const res = await getCloudJsonModel().generateContent(prompt);
  const parsed = parseJsonLoose<{ metrics: { key: string; p10: number; p50: number; p90: number }[] }>(res.response.text());
  const out: Record<string, Range> = {};
  for (const m of parsed.metrics ?? []) if ([m.p10, m.p50, m.p90].every(Number.isFinite) && m.p10 <= m.p50 && m.p50 <= m.p90) out[m.key] = { p10: m.p10, p50: m.p50, p90: m.p90 };
  return out;
}
