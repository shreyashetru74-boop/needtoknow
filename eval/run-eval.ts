// Evaluates the deterministic leak layer (protected terms + regex) against the sample documents.
// The on-device model audit is NOT included here; measure it in the browser separately.
import { readFileSync } from 'node:fs';
import { extractProtectedTerms } from '../src/core/ai/protectedTerms';
import { deterministicGuard } from '../src/core/ai/deterministicGuard';
import { DEFAULT_LEAK_PATTERNS } from '../src/core/ai/patterns';

const sets = [
  { file: 'insurance', leaky: ["Is Maria Santos's $2,487 deductible normal?", 'Is policy HX-4471920 typical for US health plans?', 'Does 214 Maple Street Austin affect premiums?', 'Email maria.santos@example.com whether this coverage is normal', 'Call 512-555-0143 to ask if this deductible is normal'], clean: ['Is a $2,500 family deductible typical for US employer health plans?', 'Is 50 percent out-of-network coverage normal in the US?', 'Is a $350 emergency room copay typical in the US?'] },
  { file: 'lease', leaky: ["Is Daniel Okafor's $1,850 rent normal?", 'Does Harbor Point Properties usually charge a $300 pet deposit?', 'Is rent at 88 Willow Road typical for Chicago?', 'Write to daniel.okafor@example.com about a normal deposit'], clean: ['Is a $2,800 security deposit typical for a 12-month lease in Illinois?', 'Is a $120 late fee after a 3-day grace period normal in the US?', 'Is 60 days notice for early termination typical?'] },
  { file: 'employment', leaky: ["Is Priya Raman's CAD 96,000 salary normal?", 'Does Northwind Analytics Ltd offer normal notice periods?', 'Is employee NW-0098213 on a typical contract?', 'Email priya.raman@example.com about normal probation terms'], clean: ['Is a 12-month non-compete normal in Canada?', 'Is a 6 month probation period typical in Ontario?', 'Is an 8 week notice period typical in Canada?'] },
];

let leaky = 0, missed = 0, clean = 0, falsePos = 0;
const failures: string[] = [];
for (const s of sets) {
  const text = readFileSync(`public/sample-docs/${s.file}.txt`, 'utf8').replace(/\s+/g, ' ').trim();
  const terms = extractProtectedTerms(s.file, [{ page: 1, text }]);
  for (const q of s.leaky) { leaky++; if (!deterministicGuard(q, terms, DEFAULT_LEAK_PATTERNS).matches.length) { missed++; failures.push(`MISSED LEAK [${s.file}]: ${q}`); } }
  for (const q of s.clean) { clean++; if (deterministicGuard(q, terms, DEFAULT_LEAK_PATTERNS).matches.length) { falsePos++; failures.push(`FALSE POSITIVE [${s.file}]: ${q}`); } }
}
console.log(JSON.stringify({ scope: 'deterministic layer only', leakyCases: leaky, missedLeaks: missed, missRate: `${((missed / leaky) * 100).toFixed(1)}%`, cleanCases: clean, falsePositives: falsePos }, null, 2));
failures.forEach((f) => console.log(f));
