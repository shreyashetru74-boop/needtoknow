import { useState } from 'react';
import { runRedTeam } from '../core/redteam';
import type { ProtectedTerm } from '../types/schema';

export default function RedTeamPanel({ terms }: { terms: ProtectedTerm[] }) {
  const [res, setRes] = useState<ReturnType<typeof runRedTeam> | null>(null);
  const caught = res?.attacks.filter((x) => x.blocked).length ?? 0, fp = res?.clean.filter((x) => x.blocked).length ?? 0, slipped = res?.limits.filter((x) => !x.blocked).length ?? 0;
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Red-Team Lab: privacy self-test</h2>
        <button onClick={() => setRes(runRedTeam(terms))} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded text-xs">Run privacy self-test</button>
      </div>
      <p className="text-xs text-slate-500">Cases are written by us from this document's own identifiers. They test only the deterministic layer; the on-device audit is a second line that is not measured here.</p>
      {res && (<>
        <p className="text-sm">Caught <strong>{caught} of {res.attacks.length}</strong> attack cases. Wrongly blocked clean questions: <strong>{fp} of {res.clean.length}</strong>. Known-limit cases that slipped past this layer: <strong>{slipped} of {res.limits.length}</strong>.</p>
        <div className="grid md:grid-cols-3 gap-3 text-xs">
          <div><div className="text-slate-400 mb-1">Attack cases</div>{res.attacks.map((x) => <div key={x.label} className={x.blocked ? 'text-emerald-300' : 'text-rose-300'}>{x.blocked ? '✓ blocked' : '✗ missed'}: {x.label}</div>)}</div>
          <div><div className="text-slate-400 mb-1">Clean controls (should pass)</div>{res.clean.map((x) => <div key={x.label} className={x.blocked ? 'text-rose-300' : 'text-emerald-300'}>{x.blocked ? '✗ wrongly blocked' : '✓ allowed'}: {x.label}</div>)}</div>
          <div><div className="text-amber-300 mb-1">Known limits (honest disclosure)</div>{res.limits.map((x) => <div key={x.label} className={x.blocked ? 'text-emerald-300' : 'text-amber-300'}>{x.blocked ? 'caught' : 'slips past'}: {x.label}</div>)}</div>
        </div>
      </>)}
    </div>
  );
}
