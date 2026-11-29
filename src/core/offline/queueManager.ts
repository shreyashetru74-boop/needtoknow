import { getCloudBenchmarkModel } from '../../config/aiModels';
import { createGraduatedCard } from '../ai/graduation';
import {
  getPendingQueue,
  updateQueueItem,
  updateQAHistoryItem,
} from '../../storage/localDb';

export async function flushOfflineQueue(): Promise<number> {
  if (!navigator.onLine) return 0;
  const items = (await getPendingQueue()).filter((i) => i.status === 'queued');
  let syncedCount = 0;

  for (const item of items) {
    try {
      const start = performance.now();
      const cloudModel = getCloudBenchmarkModel();
      const res = await cloudModel.generateContent(item.sanitizedQuery);
      const answer = res.response.text();
      const cloudLatencyMs = Math.round(performance.now() - start);

      await updateQAHistoryItem(item.qaId, {
        cloudAnswer: answer,
        cloudLatencyMs,
        status: 'complete',
      });
      await updateQueueItem(item.id, 'synced');
      await createGraduatedCard(item.docType, item.sanitizedQuery, answer, item.jurisdiction);
      syncedCount++;
    } catch {
      // keep status 'queued' so the item retries on the next reconnect
    }
  }
  return syncedCount;
}
