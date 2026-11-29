export interface Range { p10: number; p50: number; p90: number }
export const verdictOf = (v: number, r: Range) => (v < r.p10 ? 'below' : v > r.p90 ? 'above' : 'within');

// Five zones: the middle band runs from halfway(p10,p50) to halfway(p50,p90). Outside it is worth a second look.
export type Zone = 'below' | 'low' | 'mid' | 'high' | 'above';
export const zoneOf = (v: number, r: Range): Zone => {
  if (v < r.p10) return 'below';
  if (v > r.p90) return 'above';
  if (v < (r.p10 + r.p50) / 2) return 'low';
  if (v > (r.p50 + r.p90) / 2) return 'high';
  return 'mid';
};
export const zoneLabel: Record<Zone, string> = { below: 'Below typical range', low: 'Lower end of typical range', mid: 'Within typical range', high: 'Upper end of typical range', above: 'Above typical range' };
