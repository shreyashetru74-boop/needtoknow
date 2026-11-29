import { useState } from 'react';
import { getChunksByDoc } from '../storage/localDb';
import { detectRegion, extractValues, REGIONS } from '../core/audit/clauses';
import { fetchBenchmarks, Range, verdictOf } from '../core/audit/benchmark';
import type { LocalDocument } from '../types/schema';
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
type Row = { key: string; label: string; unit: string; a: number | null; b: number | null; range?: Range };

export default function ComparePanel({ docs }: { docs: LocalDocument[] }) {
  const [a, setA] = useState(''), [b, setB] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [info, setInfo] = useState({ region: '', n: 0 });
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const text = async (d: LocalDocument) => (await getChunksByDoc(d.id)).map((c) => c.text).join(' ');

  async function compare() {
    setErr(''); setRows(null);
    const da = docs.find((d) => d.id === a), db = docs.find((d) => d.id === b);
    if (!da || !db || da.id === db.id) { setErr('Pick two different documents.'); return; }
    if (da.docType !== db.docType) { setErr('Pick two documents of the same type (for example two leases).'); return; }
    setBusy(true);
    try {
      const [ta, tb] = await Promise.all([text(da), text(db)]);
      const region = detectRegion(ta), va = extractValues(da.docType, ta), vb = extractValues(da.docType, tb);
      const both = va.map((x, i) => ({ clause: x.clause, a: x.value, b: vb[i].value })).filter((x) => x.a !== null || x.b !== null);
      if (!both.length) { setErr('No standard clauses were found in these documents.'); return; }
      const ranges = await fetchBenchmarks(da.docType, region, both.map((x) => x.clause));
      setInfo({ region, n: both.length });
      setRows(both.map((x) => ({ key: x.clause.key, label: x.clause.label, unit: x.clause.unit === 'money' ? REGIONS[region].currency : x.clause.unit, a: x.a, b: x.b, range: ranges[x.clause.key] })));
    } catch { setErr('The cloud benchmark is unavailable right now. Nothing from your documents was sent.'); }
    finally { setBusy(false); }
  }
  const out = (v: number | null, r?: Range) => (v !== null && r ? verdictOf(v, r) !== 'within' : false);
  const nA = rows?.filter((r) => out(r.a, r.range)).length ?? 0, nB = rows?.filter((r) => out(r.b, r.range)).length ?? 0;
  const opt = (<>{<option value="">Choose a document</option>}{docs.map((d) => <option key={d.id} value={d.id}>{d.title} ({d.docType})</option>)}</>);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Compare two documents privately</h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select value={a} onChange={(e) => setA(e.target.value)} className="bg-slate-950 border border-slate-800 rounded px-2 py-1">{opt}</select>
          <span>vs</span>
          <select value={b} onChange={(e) => setB(e.target.value)} className="bg-slate-950 border border-slate-800 rounded px-2 py-1">{opt}</select>
          <button onClick={compare} disabled={busy} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 rounded text-sm">{busy ? 'Comparing...' : 'Compare privately'}</button>
        </div>
      </div>
      <p className="text-xs text-slate-500">Load two documents of the same type from the samples (for example "Sample rental lease" and "Sample rental lease B").</p>
      {err && <p className="text-xs text-amber-400">{err}</p>}
      {rows && (<>
        <p className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-900 rounded px-2 py-1">Neither document left this device. One cloud request carried only: {info.region} + {info.n} clause names. Ranges are AI estimates.</p>
        <p className="text-sm">Summary: <strong>A</strong> is outside the typical range on {nA} of {rows.length} clauses; <strong>B</strong> on {nB}. {nA === nB ? 'They are similar on this measure.' : nA < nB ? 'A is closer to typical terms.' : 'B is closer to typical terms.'}</p>
        {rows.map((r) => {
          if (!r.range) return <div key={r.key} className="text-xs text-slate-400">{r.label}: no estimate returned</div>;
          const { p10, p50, p90 } = r.range, vals = [p10, p90, r.a ?? p50, r.b ?? p50];
          const lo = Math.min(...vals) * 0.85, hi = Math.max(...vals) * 1.1, pos = (x: number) => `${Math.max(0, Math.min(100, ((x - lo) / (hi - lo)) * 100))}%`;
          const chip = (n: string, v: number | null) => <span className="text-xs mr-2">{n}: {v === null ? 'not found' : `${fmt(v)} (${verdictOf(v, r.range!)})`}</span>;
          return (
            <div key={r.key} className="space-y-1">
              <div className="text-sm">{r.label} <span className="text-slate-500">({r.unit})</span></div>
              <div className="relative h-4 bg-slate-800 rounded">
                <div className="absolute h-4 bg-sky-700/70 rounded" style={{ left: pos(p10), width: `calc(${pos(p90)} - ${pos(p10)})` }} />
                <div className="absolute h-4 w-0.5 bg-sky-200" style={{ left: pos(p50) }} />
                {r.a !== null && <div className="absolute -top-1 h-6 w-2 rounded bg-emerald-400 text-[9px] text-slate-900 text-center leading-6" style={{ left: pos(r.a) }} title="A">A</div>}
                {r.b !== null && <div className="absolute -top-1 h-6 w-2 rounded bg-violet-400 text-[9px] text-slate-900 text-center leading-6" style={{ left: pos(r.b) }} title="B">B</div>}
              </div>
              <div>{chip('A', r.a)}{chip('B', r.b)}<span className="text-[11px] text-slate-500">typical {fmt(p10)} to {fmt(p90)}</span></div>
            </div>
          );
        })}
      </>)}
    </div>
  );
}
