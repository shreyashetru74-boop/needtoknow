import { useState } from 'react';
import { getChunksByDoc } from '../storage/localDb';
import { detectRegion, extractValues, REGIONS } from '../core/audit/clauses';
import { fetchBenchmarks, Range } from '../core/audit/benchmark';
import { getProtectedTermsByDoc } from '../storage/localDb';
import { draftTemplate } from '../core/audit/pushback';
import { rehydrate } from '../core/audit/rehydrate';
import { zoneOf, zoneLabel, Zone } from '../core/audit/verdict';
import type { LocalDocument } from '../types/schema';

type Row = { key: string; label: string; unit: string; value: number | null; range?: Range };
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });

export default function AuditPanel({ doc }: { doc: LocalDocument }) {
  const [region, setRegion] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(0);
  const [note, setNote] = useState<{ label: string; prompt: string; template: string; text: string; filled: string[]; open: string[] } | null>(null);
  const [show, setShow] = useState<'draft' | 'wire'>('draft');
  const [noteBusy, setNoteBusy] = useState(false);

  async function draft(r: Row, zone: Zone) {
    setNoteBusy(true); setNote(null); setShow('draft');
    try {
      const rangeText = `${fmt(r.range!.p10)} to ${fmt(r.range!.p90)} ${r.unit}`;
      const { prompt, template } = await draftTemplate(doc.docType, region!, r.label, zone, rangeText);
      const terms = await getProtectedTermsByDoc(doc.id);
      setNote({ label: r.label, prompt, template, ...rehydrate(template, terms, `${fmt(r.value!)} ${r.unit}`, rangeText) });
    } catch { setErr('Could not draft the note right now.'); } finally { setNoteBusy(false); }
  }

  async function audit() {
    setBusy(true); setErr(''); setRows(null);
    try {
      const text = (await getChunksByDoc(doc.id)).map((c) => c.text).join(' ');
      const r = region ?? detectRegion(text);
      setRegion(r);
      const found = extractValues(doc.docType, text);
      const present = found.filter((f) => f.value !== null);
      if (!present.length) { setErr('No standard clauses were found in this document.'); return; }
      const ranges = await fetchBenchmarks(doc.docType, r, present.map((f) => f.clause));
      setSent(present.length);
      setRows(found.map((f) => ({ key: f.clause.key, label: f.clause.label, unit: f.clause.unit === 'money' ? REGIONS[r].currency : f.clause.unit, value: f.value, range: ranges[f.clause.key] })));
    } catch (e) { setErr('The cloud benchmark is unavailable right now. Your values were not sent anywhere.'); }
    finally { setBusy(false); }
  }

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Fairness Scorecard</h2>
        <div className="flex items-center gap-2">
          <select value={region ?? ''} onChange={(e) => setRegion(e.target.value || null)} className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs">
            <option value="">Region: auto-detect</option>
            {Object.keys(REGIONS).map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <button onClick={audit} disabled={busy} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 rounded text-sm">{busy ? 'Auditing...' : 'Audit my document'}</button>
        </div>
      </div>
      {err && <p className="text-xs text-amber-400">{err}</p>}
      {rows && (<>
        <p className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-900 rounded px-2 py-1">
          Your values never left this device. The cloud saw only: {region} + {sent} clause names. Ranges below are AI estimates, not statistics or legal advice.
        </p>
        {rows.map((r) => {
          if (r.value === null) return <div key={r.key} className="text-xs text-slate-500">{r.label}: not found in this document</div>;
          if (!r.range) return <div key={r.key} className="text-xs text-slate-400">{r.label}: {fmt(r.value)} {r.unit} (no estimate returned)</div>;
          const { p10, p50, p90 } = r.range, v = r.value;
          const lo = Math.min(p10, v) * 0.85, hi = Math.max(p90, v) * 1.1, pos = (x: number) => `${Math.max(0, Math.min(100, ((x - lo) / (hi - lo)) * 100))}%`;
          const zone = zoneOf(v, r.range), verdict = zoneLabel[zone];
          const ok = zone === 'mid';
          return (
            <div key={r.key} className="space-y-1">
              <div className="flex justify-between text-sm"><span>{r.label}: <strong>{fmt(v)} {r.unit}</strong></span>
                <span className={`text-xs px-1.5 py-0.5 rounded ${ok ? 'bg-emerald-900 text-emerald-200' : 'bg-amber-900 text-amber-200'}`}>{verdict}</span></div>
              <div className="relative h-3 bg-slate-800 rounded">
                <div className="absolute h-3 bg-sky-700/70 rounded" style={{ left: pos(p10), width: `calc(${pos(p90)} - ${pos(p10)})` }} />
                <div className="absolute h-3 w-0.5 bg-sky-200" style={{ left: pos(p50) }} />
                <div className={`absolute -top-1 h-5 w-1.5 rounded ${ok ? 'bg-emerald-400' : 'bg-amber-400'}`} style={{ left: pos(v) }} title="Your value" />
              </div>
              <div className="text-[11px] text-slate-500">Estimated typical range: {fmt(p10)} to {fmt(p90)} (middle {fmt(p50)}) {r.unit}</div>
              {!ok && <button onClick={() => draft(r, zone)} disabled={noteBusy} className="text-xs px-2 py-1 bg-slate-800 hover:bg-slate-700 rounded disabled:opacity-40">{noteBusy ? 'Drafting...' : 'Draft pushback note'}</button>}
            </div>
          );
        })}
        {note && (
          <div className="border border-slate-800 rounded p-3 space-y-2 text-sm">
            <div className="flex gap-2 text-xs">
              <button onClick={() => setShow('draft')} className={`px-2 py-1 rounded ${show === 'draft' ? 'bg-emerald-900 text-emerald-200' : 'bg-slate-800'}`}>Your draft (on this device)</button>
              <button onClick={() => setShow('wire')} className={`px-2 py-1 rounded ${show === 'wire' ? 'bg-sky-900 text-sky-200' : 'bg-slate-800'}`}>What the cloud saw</button>
            </div>
            {show === 'draft' ? (<>
              <pre className="whitespace-pre-wrap font-sans">{note.filled.length ? note.text.split(new RegExp(`(${note.filled.map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`)).map((p, i) => note.filled.includes(p) ? <mark key={i} className="bg-emerald-500/30 text-emerald-200 rounded px-0.5">{p}</mark> : <span key={i}>{p}</span>) : note.text}</pre>
              {note.open.length > 0 && <p className="text-xs text-amber-400">Fill in these yourself: {note.open.join(', ')}</p>}
              <p className="text-xs text-slate-500">Green text was filled in on this device. Re-hydrated locally: {note.filled.length} items.</p>
              <button onClick={() => navigator.clipboard?.writeText(note.text)} className="text-xs px-2 py-1 bg-slate-800 hover:bg-slate-700 rounded">Copy note</button>
            </>) : (<>
              <p className="text-xs text-slate-400">Sent to the cloud: only the clause name, region, its own typical range, and where your value sits relative to it (for example high end, or above). Not your value, name, or counterparty.</p>
              <pre className="whitespace-pre-wrap font-sans text-xs text-sky-300">{note.prompt}</pre>
              <p className="text-xs text-slate-400">Template returned:</p>
              <pre className="whitespace-pre-wrap font-sans text-xs text-sky-300">{note.template}</pre>
            </>)}
          </div>
        )}
      </>)}
    </div>
  );
}
