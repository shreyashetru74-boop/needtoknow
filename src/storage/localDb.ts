import { openDB, IDBPDatabase } from 'idb';
import {
  DocumentChunk,
  KnowledgeCard,
  LocalDocument,
  PendingQueueItem,
  ProtectedTerm,
  QAHistoryItem,
} from '../types/schema';

const DB_NAME = 'needtoknow_local';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore('documents', { keyPath: 'id' });
        const chunkStore = db.createObjectStore('chunks', { keyPath: 'id' });
        chunkStore.createIndex('docId', 'docId');
        const ptStore = db.createObjectStore('protectedTerms', { keyPath: 'id' });
        ptStore.createIndex('docId', 'docId');
        db.createObjectStore('qaHistory', { keyPath: 'id' });
        db.createObjectStore('pendingQueue', { keyPath: 'id' });
        db.createObjectStore('knowledgeCards', { keyPath: 'id' });
      },
    });
  }
  return dbPromise;
}

export async function saveDocumentBundle(
  doc: LocalDocument,
  chunks: DocumentChunk[],
  terms: ProtectedTerm[]
) {
  const db = await getDb();
  const tx = db.transaction(['documents', 'chunks', 'protectedTerms'], 'readwrite');
  await tx.objectStore('documents').put(doc);
  for (const c of chunks) await tx.objectStore('chunks').put(c);
  for (const t of terms) await tx.objectStore('protectedTerms').put(t);
  await tx.done;
}

export async function getAllDocuments(): Promise<LocalDocument[]> {
  return (await getDb()).getAll('documents');
}

export async function getChunksByDoc(docId: string): Promise<DocumentChunk[]> {
  return (await getDb()).getAllFromIndex('chunks', 'docId', docId);
}

export async function getProtectedTermsByDoc(docId: string): Promise<ProtectedTerm[]> {
  return (await getDb()).getAllFromIndex('protectedTerms', 'docId', docId);
}

export async function saveQAHistoryItem(item: QAHistoryItem) {
  await (await getDb()).put('qaHistory', item);
}

export async function updateQAHistoryItem(id: string, patch: Partial<QAHistoryItem>) {
  const db = await getDb();
  const existing = await db.get('qaHistory', id);
  if (existing) await db.put('qaHistory', { ...existing, ...patch });
}

export async function getAllQAHistory(): Promise<QAHistoryItem[]> {
  const all = await (await getDb()).getAll('qaHistory');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function enqueueOfflineQuery(item: PendingQueueItem) {
  await (await getDb()).put('pendingQueue', item);
}

export async function getPendingQueue(): Promise<PendingQueueItem[]> {
  return (await getDb()).getAll('pendingQueue');
}

export async function updateQueueItem(id: string, status: PendingQueueItem['status']) {
  const db = await getDb();
  const existing = await db.get('pendingQueue', id);
  if (existing) await db.put('pendingQueue', { ...existing, status });
}

export async function saveKnowledgeCard(card: KnowledgeCard) {
  await (await getDb()).put('knowledgeCards', card);
}

export async function getAllKnowledgeCards(): Promise<KnowledgeCard[]> {
  return (await getDb()).getAll('knowledgeCards');
}
