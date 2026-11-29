const STOP = new Set(['a','an','the','is','are','of','for','in','on','to','and','or','what','whats','typical','normal','average','usual','us','united','states','health','insurance','plan','policy','does','do','how','much','my','your','that','this','with','it','be','by','at','as','from','amount','cost','after']);
// Qualifiers that change the meaning of a question: they must match exactly between two questions.
const QUAL = new Set(['family','individual','single','annual','monthly','weekly','daily','emergency','primary','specialist','network','outofnetwork','innetwork','hmo','ppo','hdhp','brand','generic','deposit','pet','late','security','probation','noncompete']);
const norm = (q: string) => q.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
function toks(q: string) {
  const w = norm(q).split(' ').filter(Boolean);
  const nums = w.filter((x) => /\d/.test(x)).sort().join(',');
  const words = new Set(w.filter((x) => !/\d/.test(x) && !STOP.has(x)).map((x) => x.replace(/s$/, '')));
  return { nums, words, qual: [...words].filter((x) => QUAL.has(x)).sort().join(',') };
}
// Content-word overlap (Jaccard >= 0.5) with exact agreement on numbers and meaning-changing qualifiers.
export function isSimilarQuestion(a: string, b: string): boolean {
  const x = toks(a), y = toks(b);
  if (x.nums !== y.nums || x.qual !== y.qual) return false;
  const inter = [...x.words].filter((w) => y.words.has(w)).length;
  const uni = new Set([...x.words, ...y.words]).size || 1;
  return inter / uni >= 0.5;
}
