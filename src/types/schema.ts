export type DocType = 'insurance' | 'lease' | 'employment';
export type CloudMode = 'never' | 'ask' | 'auto';
export type InferenceSource = 'ON_DEVICE' | 'IN_CLOUD' | 'GRADUATED_CACHE' | 'MANUAL_AIRLOCK';

export interface LocalDocument {
  id: string;
  title: string;
  docType: DocType;
  pageCount: number;
  uploadedAt: number;
}

export interface DocumentChunk {
  id: string;
  docId: string;
  page: number;
  text: string;
}

export interface ProtectedTerm {
  id: string;
  docId: string;
  term: string;
  kind: 'name' | 'id' | 'org' | 'address';
}

export interface SplitterOutput {
  privateAnswer: string;
  sourcePages: number[];
  needsWorldKnowledge: boolean;
  generalizedPublicQuery: string;
  jurisdiction: string;
  confidence: 'high' | 'low';
}

export interface LeakMatch {
  span: string;
  reason: string;
  suggestedReplacement: string;
}

export interface LeakAuditResult {
  safe: boolean;
  sanitizedQuery: string;
  matches: LeakMatch[];
}

export interface QAHistoryItem {
  matchedQuestion?: string;
  id: string;
  docId: string;
  question: string;
  privateAnswer: string;
  sourcePages: number[];
  publicQuerySent: string | null;
  cloudAnswer: string | null;
  inferenceSource: InferenceSource;
  localLatencyMs: number;
  cloudLatencyMs: number;
  cacheHit: boolean;
  leakGuardTriggered: boolean;
  status: 'complete' | 'queued_offline' | 'local_only' | 'cloud_error';
  createdAt: number;
}

export interface PendingQueueItem {
  id: string;
  qaId: string;
  docType: DocType;
  jurisdiction: string;
  sanitizedQuery: string;
  status: 'queued' | 'synced' | 'failed';
  queuedAt: number;
}

export interface KnowledgeCard {
  id: string;
  docType: DocType;
  generalizedQuestion: string;
  benchmarkAnswer: string;
  jurisdiction: string;
  hitCount: number;
  createdAt: number;
  expiresAt: number;
}

export interface TelemetrySummary {
  localExtractions: number;
  cloudCalls: number;
  cacheHits: number;
  leaksBlocked: number;
  updatedAt: number;
}
