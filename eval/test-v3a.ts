import { readFileSync } from 'node:fs';
import { isSimilarQuestion } from '../src/core/ai/similarity';
import { extractValues } from '../src/core/audit/clauses';
let bad = 0; const t = (n: string, ok: boolean) => { console.log((ok ? 'PASS ' : 'FAIL ') + n); if (!ok) bad++; };
const S = isSimilarQuestion;
t('ER paraphrases match', S('What is the typical cost of an emergency room visit with health insurance after meeting the deductible in the US?', 'What is a typical emergency room copay after deductible in the United States?'));
t('deductible paraphrases match', S('What are typical annual family deductibles for US health plans?', 'What is a typical annual family deductible amounts for health insurance plans?'));
t('family vs individual do not match', !S('What is a typical annual family deductible?', 'What is a typical annual individual deductible?'));
t('different numbers do not match', !S('Is a $2,500 family deductible typical?', 'Is a $5,000 family deductible typical?'));
t('different topics do not match', !S('What is a typical annual family deductible?', 'What is a typical annual family out-of-pocket maximum?'));
const want: Record<string, Record<string, number>> = { insurance: { deductible: 2487, oop_max: 8900, pcp_copay: 30, er_cost: 350 }, lease: { rent: 1850, deposit: 2775, late_fee: 120, notice: 60 }, employment: { salary: 96000, probation: 6, notice_after: 8, noncompete: 12, vacation: 15 } };
for (const d of Object.keys(want)) { const txt = readFileSync(`public/sample-docs/${d}.txt`, 'utf8'); const got = extractValues(d as any, txt); for (const g of got) t(`${d}.${g.clause.key} = ${want[d][g.clause.key]}`, g.value === want[d][g.clause.key]); }
process.exit(bad ? 1 : 0);
