import { useEffect, useState } from 'react';
import { getChunksByDoc } from '../storage/localDb';
import { deterministicGuard } from '../core/ai/deterministicGuard';
import { runFailClosedLeakGuard } from '../core/ai/leakGuard';
import { DEFAULT_LEAK_PATTERNS } from '../core/ai/patterns';
import { useLastPayload } from '../core/payload';
import type { LocalDocument, ProtectedTerm, QAHistoryItem } from '../types/schema';

const spansIn = (q: string, terms: ProtectedTerm[]) => [...new Set(deterministicGuard(q, terms, DEFAULT_LEAK_PATTERNS).matches.map((m) => m.span))];
export const countIdentifiers = (q: string, terms: ProtectedTerm[]) => spansIn(q, terms).length;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function Highlight({ text, spans }: { text: string; spans: string[] }) {
  if (!spans.length) return <>{text}</>;
  return <>{text.split(new RegExp(`(${spans.map(esc).join('|')})`, 'gi')).map((p, i) => spans.some((s) => s.toLowerCase() === p.toLowerCase()) ? <mark key={i} className="bg-rose-500/30 text-rose-200 rounded px-0.5">{p}</mark> : <span key={i}>{p}</span>)}</>;
}

export default function PrivacyTools({ doc, history, question, terms, kept }: { doc: LocalDocument; history: QAHistoryItem[]; question: string; terms: ProtectedTerm[]; kept: number }) {
  const [bytes, setBytes] = useState(0);
  const [sim, setSim] = useState<{ draft: string; spans: string[]; clean: string } | null>(null);
  useEffect(() => { getChunksByDoc(doc.id).then((cs) => setBytes(new TextEncoder().encode(cs.map((c) => c.text).join(' ')).length)); }, [doc.id]);
  const chips = spansIn(question, terms);
  const stored = useLastPayload();
  const hist = [...history].sort((a, b) => b.createdAt - a.createdAt).find((h) => h.publicQuerySent && h.inferenceSource === 'IN_CLOUD');
  const last = stored && stored.at > (hist?.createdAt ?? 0) ? { label: stored.label, text: stored.text } : hist ? { label: 'Question', text: hist.publicQuerySent! } : null;

  async function simulate() {
    const name = terms.find((t) => t.kind === 'name')?.term ?? 'Jane Roe', id = terms.find((t) => t.kind === 'id')?.term ?? 'AB-123456', org = terms.find((t) => t.kind === 'org')?.term;
    const draft = `Is ${name}'s deductible on policy ${id}${org ? ' with ' + org : ''} normal? Reply to jane.roe@example.com`;
    const r = await runFailClosedLeakGuard(draft, terms, false); // deterministic layer only; nothing is sent anywhere
    setSim({ draft, spans: [...new Set(r.matches.map((m) => m.span))], clean: r.sanitizedQuery });
  }

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3 text-sm">
      <div className="grid sm:grid-cols-3 gap-3 text-xs">
        <div><div className="text-slate-500">Document kept on this device</div><div className="text-lg">{(bytes / 1024).toFixed(1)} KB</div></div>
        <div><div className="text-slate-500">Last cloud payload</div><div className="text-lg">{last ? `${new TextEncoder().encode(last.text).length} bytes` : 'none yet'}</div>
          {last && <div className="text-slate-400 italic break-words">{last.label}: "{last.text.length > 160 ? last.text.slice(0, 160) + '…' : last.text}"</div>}</div>
        <div><div className="text-slate-500">Identifiers kept on device</div><div className="text-lg">{kept}</div></div>
      </div>
      {chips.length > 0 && <div className="flex flex-wrap gap-1 text-xs"><span className="text-slate-500">In your question, kept on device:</span>{chips.map((c) => <span key={c} className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-200 border border-rose-900">{c}</span>)}</div>}
      <div className="flex items-center gap-2 text-xs">
        <button onClick={simulate} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded">Simulate a model slip</button>
        <span className="text-slate-500">Runs a deliberately leaky draft through the real leak guard. Simulation only: nothing is sent.</span>
      </div>
      {sim && <div className="text-xs border border-rose-900 rounded p-2 space-y-1">
        <div><span className="text-rose-300 font-medium">Blocked before sending ({sim.spans.length} identifiers).</span> Draft: <Highlight text={sim.draft} spans={sim.spans} /></div>
        <div className="text-slate-400">What would have been allowed after redaction: {sim.clean}</div></div>}
    </div>
  );
}
