import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { KnowledgeCard, TelemetrySummary } from '../types/schema';

export async function syncKnowledgeCardToCloud(card: KnowledgeCard) {
  const uid = auth.currentUser?.uid;
  if (!uid || !navigator.onLine) return;
  try {
    await setDoc(doc(db, 'users', uid, 'knowledgeCards', card.id), card);
  } catch {
    // Non-blocking sync
  }
}

export async function syncTelemetryToCloud(summary: TelemetrySummary) {
  const uid = auth.currentUser?.uid;
  if (!uid || !navigator.onLine) return;
  try {
    await setDoc(doc(db, 'users', uid, 'telemetry', 'summary'), summary, { merge: true });
  } catch {
    // Non-blocking sync
  }
}
