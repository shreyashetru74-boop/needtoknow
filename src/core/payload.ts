import { useSyncExternalStore } from 'react';
// Tracks the most recent text sent to the cloud by any feature (Q&A, scorecard, pushback note).
type P = { label: string; text: string; at: number } | null;
let cur: P = null;
const subs = new Set<() => void>();
export function setLastPayload(label: string, text: string) { cur = { label, text, at: Date.now() }; subs.forEach((f) => f()); }
export const useLastPayload = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => cur);
