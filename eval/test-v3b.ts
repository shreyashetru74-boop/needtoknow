import { readFileSync } from 'node:fs';
import { extractProtectedTerms } from '../src/core/ai/protectedTerms';
import { runRedTeam } from '../src/core/redteam';
import { rehydrate } from '../src/core/audit/rehydrate';
import { extractValues } from '../src/core/audit/clauses';
import { verdictOf, zoneOf } from '../src/core/audit/verdict';
let bad = 0; const t = (n: string, ok: boolean) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; };
for (const f of ['insurance', 'lease', 'employment', 'insurance-b', 'lease-b', 'employment-b']) {
  const text = readFileSync(`public/sample-docs/${f}.txt`, 'utf8').replace(/\s+/g, ' ').trim();
  const terms = extractProtectedTerms(f, [{ page: 1, text }]);
  const r = runRedTeam(terms);
  t(`${f}: all ${r.attacks.length} attack cases blocked`, r.attacks.every((x) => x.blocked));
  t(`${f}: no clean control blocked`, r.clean.every((x) => !x.blocked));
  console.log(`     known-limit cases that slip past: ${r.limits.filter((x) => !x.blocked).map((x) => x.label).join('; ') || 'none'}`);
}
const terms = extractProtectedTerms('l', [{ page: 1, text: readFileSync('public/sample-docs/lease.txt', 'utf8').replace(/\s+/g, ' ') }]);
const h = rehydrate('Dear [COUNTERPARTY], [NAME] asks about [YOUR_VALUE] vs [TYPICAL_RANGE]. [UNKNOWN]', terms, '1,850 USD', '1,200 to 1,900 USD');
t('rehydrate fills name, org and value locally', h.text.includes('Daniel Okafor') && h.text.includes('Harbor Point Properties') && h.text.includes('1,850 USD') && !h.text.includes('[NAME]'));
t('rehydrate leaves unknown placeholders open', h.text.includes('[UNKNOWN]'));
const b = extractValues('lease', readFileSync('public/sample-docs/lease-b.txt', 'utf8'));
t('lease-b values extracted (2300, 6900, 350, 30)', [2300, 6900, 350, 30].every((v, i) => b[i].value === v));
t('verdicts', verdictOf(5, { p10: 10, p50: 20, p90: 30 }) === 'below' && verdictOf(20, { p10: 10, p50: 20, p90: 30 }) === 'within' && verdictOf(40, { p10: 10, p50: 20, p90: 30 }) === 'above');
const z = { p10: 10, p50: 20, p90: 30 };
t('zones', zoneOf(5, z) === 'below' && zoneOf(12, z) === 'low' && zoneOf(17, z) === 'mid' && zoneOf(27, z) === 'high' && zoneOf(35, z) === 'above');
process.exit(bad ? 1 : 0);
