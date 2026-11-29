import type { ProtectedTerm } from '../../types/schema';
// The cloud returns a template with placeholders; real names and figures are filled in here, on-device.
export function rehydrate(template: string, terms: ProtectedTerm[], valueText: string, rangeText: string) {
  const first = (k: ProtectedTerm['kind']) => terms.find((t) => t.kind === k)?.term;
  const map: Record<string, string | undefined> = { '[NAME]': first('name'), '[COUNTERPARTY]': first('org'), '[YOUR_VALUE]': valueText, '[TYPICAL_RANGE]': rangeText };
  const filled: string[] = [], open: string[] = [];
  let text = template;
  for (const [k, v] of Object.entries(map)) { if (!text.includes(k)) continue; if (v) { text = text.split(k).join(v); filled.push(v); } else open.push(k); }
  return { text: text + '\n\n(General negotiation note, not legal advice.)', filled, open };
}
