import { useState } from 'react';
import { stripMarkdown } from '../core/ai/text';

const BENCHMARK_RE = /\b(normal|typical|average|standard|reasonable|legal|legally|compare|comparison|fair)\b/i;
import { getCloudBenchmarkModel } from '../config/aiModels';
import { getRemoteConfigValues } from '../config/firebase';
import { retrieveTopChunks } from '../core/pdf/chunker';
import { runQuestionSplitter } from '../core/ai/splitter';
import { runFailClosedLeakGuard } from '../core/ai/leakGuard';
import { createGraduatedCard, findGraduatedCard } from '../core/ai/graduation';
import {
  enqueueOfflineQuery,
  getChunksByDoc,
  getProtectedTermsByDoc,
  saveQAHistoryItem,
} from '../storage/localDb';
import { syncKnowledgeCardToCloud } from '../storage/cloudSync';
import {
  CloudMode,
  LeakAuditResult,
  LocalDocument,
  QAHistoryItem,
} from '../types/schema';

export interface PendingLeakApproval {
  qaDraft: QAHistoryItem;
  audit: LeakAuditResult;
  docType: LocalDocument['docType'];
  jurisdiction: string;
}

export function useHybridQuery(onComplete: (item: QAHistoryItem) => void) {
  const [loading, setLoading] = useState(false);
  const [pendingApproval, setPendingApproval] = useState<PendingLeakApproval | null>(null);

  async function executeCloudStep(
    qaDraft: QAHistoryItem,
    sanitizedQuery: string,
    docType: LocalDocument['docType'],
    jurisdiction: string
  ) {
    const { cloudKillSwitch } = getRemoteConfigValues();
    if (cloudKillSwitch) {
      const finalItem: QAHistoryItem = {
        ...qaDraft,
        status: 'local_only',
        cloudAnswer: 'Cloud verification is temporarily disabled via Remote Config.',
      };
      await saveQAHistoryItem(finalItem);
      onComplete(finalItem);
      return;
    }

    if (!navigator.onLine) {
      const queuedItem: QAHistoryItem = {
        ...qaDraft,
        publicQuerySent: sanitizedQuery,
        status: 'queued_offline',
      };
      await saveQAHistoryItem(queuedItem);
      await enqueueOfflineQuery({
        id: crypto.randomUUID(),
        qaId: queuedItem.id,
        docType,
        jurisdiction,
        sanitizedQuery,
        status: 'queued',
        queuedAt: Date.now(),
      });
      onComplete(queuedItem);
      return;
    }

    try {
      const start = performance.now();
      const cloudModel = getCloudBenchmarkModel();
      const res = await cloudModel.generateContent(sanitizedQuery);
      const cloudAnswer = stripMarkdown(res.response.text());
      const cloudLatencyMs = Math.round(performance.now() - start);

      const card = await createGraduatedCard(docType, sanitizedQuery, cloudAnswer, jurisdiction);
      syncKnowledgeCardToCloud(card);

      const finalItem: QAHistoryItem = {
        ...qaDraft,
        publicQuerySent: sanitizedQuery,
        cloudAnswer,
        cloudLatencyMs,
        inferenceSource: 'IN_CLOUD',
        status: 'complete',
      };
      await saveQAHistoryItem(finalItem);
      onComplete(finalItem);
    } catch {
      const errItem: QAHistoryItem = {
        ...qaDraft,
        publicQuerySent: sanitizedQuery,
        cloudAnswer: 'Cloud benchmark unavailable right now. Your private on-device answer is shown on the left.',
        status: 'cloud_error',
      };
      await saveQAHistoryItem(errItem);
      onComplete(errItem);
    }
  }

  async function ask(doc: LocalDocument, question: string, cloudMode: CloudMode, localAvailable: boolean) {
    setLoading(true);
    try {
      const chunks = await getChunksByDoc(doc.id);
      const terms = await getProtectedTermsByDoc(doc.id);
      const topChunks = retrieveTopChunks(question, chunks, 3);

      if (!localAvailable) {
        const audit = await runFailClosedLeakGuard(question, terms, false);
        const draft: QAHistoryItem = {
          id: crypto.randomUUID(),
          docId: doc.id,
          question,
          privateAnswer: `Manual Airlock Mode (on-device model unavailable). Top retrieved excerpt (Page ${topChunks[0]?.page ?? 1}):\n\n"${topChunks[0]?.text.slice(0, 350)}..."`,
          sourcePages: topChunks.map((c) => c.page),
          publicQuerySent: null,
          cloudAnswer: null,
          inferenceSource: 'MANUAL_AIRLOCK',
          localLatencyMs: 0,
          cloudLatencyMs: 0,
          cacheHit: false,
          leakGuardTriggered: !audit.safe,
          status: 'local_only',
          createdAt: Date.now(),
        };
        setPendingApproval({ qaDraft: draft, audit, docType: doc.docType, jurisdiction: 'General' });
        return;
      }

      const { output, latencyMs } = await runQuestionSplitter(question, doc.docType, topChunks);

      const baseDraft: QAHistoryItem = {
        id: crypto.randomUUID(),
        docId: doc.id,
        question,
        privateAnswer: output.privateAnswer,
        sourcePages: output.sourcePages,
        publicQuerySent: null,
        cloudAnswer: null,
        inferenceSource: 'ON_DEVICE',
        localLatencyMs: latencyMs,
        cloudLatencyMs: 0,
        cacheHit: false,
        leakGuardTriggered: false,
        status: 'local_only',
        createdAt: Date.now(),
      };

      // Benchmark wording always takes the cloud path, even if the small model skipped it. The leak guard below still runs.
      const benchmarkAsked = BENCHMARK_RE.test(question);
      if (benchmarkAsked && !output.generalizedPublicQuery) {
        output.generalizedPublicQuery = `${doc.docType} (${output.jurisdiction}): ${question.replace(/\b(my|our)\b/gi, 'a')}`;
      }
      if (!(output.needsWorldKnowledge || benchmarkAsked) || !output.generalizedPublicQuery || cloudMode === 'never') {
        await saveQAHistoryItem(baseDraft);
        onComplete(baseDraft);
        return;
      }

      const cached = await findGraduatedCard(doc.docType, output.generalizedPublicQuery, output.jurisdiction);
      if (cached) {
        const cachedItem: QAHistoryItem = {
          ...baseDraft,
          publicQuerySent: cached.generalizedQuestion,
          cloudAnswer: cached.benchmarkAnswer,
          inferenceSource: 'GRADUATED_CACHE',
          matchedQuestion: cached.generalizedQuestion,
          cacheHit: true,
          status: 'complete',
        };
        await saveQAHistoryItem(cachedItem);
        onComplete(cachedItem);
        return;
      }

      const audit = await runFailClosedLeakGuard(output.generalizedPublicQuery, terms, true);
      if (!audit.safe || cloudMode === 'ask') {
        setPendingApproval({
          qaDraft: { ...baseDraft, leakGuardTriggered: !audit.safe },
          audit,
          docType: doc.docType,
          jurisdiction: output.jurisdiction,
        });
        return;
      }

      await executeCloudStep(baseDraft, audit.sanitizedQuery, doc.docType, output.jurisdiction);
    } finally {
      setLoading(false);
    }
  }

  async function approveOutgoing(editedQuery: string) {
    if (!pendingApproval) return;
    const { qaDraft, docType, jurisdiction } = pendingApproval;
    setPendingApproval(null);
    setLoading(true);
    try {
      await executeCloudStep(qaDraft, editedQuery, docType, jurisdiction);
    } finally {
      setLoading(false);
    }
  }

  async function keepLocalOnly() {
    if (!pendingApproval) return;
    const { qaDraft } = pendingApproval;
    setPendingApproval(null);
    await saveQAHistoryItem(qaDraft);
    onComplete(qaDraft);
  }

  return { ask, loading, pendingApproval, approveOutgoing, keepLocalOnly };
}
