import React, { useEffect, useState } from 'react';
import AuditPanel from './components/AuditPanel';
import ComparePanel from './components/ComparePanel';
import RedTeamPanel from './components/RedTeamPanel';
import PrivacyTools, { countIdentifiers } from './components/PrivacyTools';
import { getProtectedTermsByDoc } from './storage/localDb';
import type { ProtectedTerm } from './types/schema';
import { stripMarkdown } from './core/ai/text';
import { Shield, Cloud, Cpu, Lock, Upload, WifiOff, Database, AlertTriangle } from 'lucide-react';
import { initFirebaseServices } from './config/firebase';
import { checkLocalModelAvailability, ModelAvailability, triggerModelDownload } from './core/ai/availability';
import { extractPdfPages } from './core/pdf/extractor';
import { chunkPages } from './core/pdf/chunker';
import { extractProtectedTerms } from './core/ai/protectedTerms';
import { flushOfflineQueue } from './core/offline/queueManager';
import {
  getAllDocuments,
  getAllKnowledgeCards,
  getAllQAHistory,
  saveDocumentBundle,
} from './storage/localDb';
import { syncTelemetryToCloud } from './storage/cloudSync';
import { useHybridQuery } from './hooks/useHybridQuery';
import { CloudMode, DocType, KnowledgeCard, LocalDocument, QAHistoryItem } from './types/schema';

const SAMPLES: Array<{ title: string; type: DocType; path: string }> = [
  { title: 'Sample health policy', type: 'insurance', path: '/sample-docs/insurance.txt' },
  { title: 'Sample rental lease', type: 'lease', path: '/sample-docs/lease.txt' },
  { title: 'Sample employment contract', type: 'employment', path: '/sample-docs/employment.txt' },
  { title: 'Sample health policy B', type: 'insurance', path: '/sample-docs/insurance-b.txt' },
  { title: 'Sample rental lease B', type: 'lease', path: '/sample-docs/lease-b.txt' },
  { title: 'Sample employment contract B', type: 'employment', path: '/sample-docs/employment-b.txt' },
];

const cloudBadge = (i: { inferenceSource: string; status: string }) =>
  i.inferenceSource === 'IN_CLOUD' ? 'IN_CLOUD' : i.inferenceSource === 'GRADUATED_CACHE' ? 'CACHED' : i.inferenceSource === 'MANUAL_AIRLOCK' ? 'AIRLOCK' : i.status === 'queued_offline' ? 'QUEUED' : null;

export default function App() {
  const [availability, setAvailability] = useState<ModelAvailability>('unavailable');
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [docs, setDocs] = useState<LocalDocument[]>([]);
  const [activeDoc, setActiveDoc] = useState<LocalDocument | null>(null);
  const [docType, setDocType] = useState<DocType>('insurance');
  const [cloudMode, setCloudMode] = useState<CloudMode>('auto');
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<QAHistoryItem[]>([]);
  const [cards, setCards] = useState<KnowledgeCard[]>([]);
  const [editableQuery, setEditableQuery] = useState('');
  const [terms, setTerms] = useState<ProtectedTerm[]>([]);
  const [kept, setKept] = useState(0);
  useEffect(() => { if (activeDoc) getProtectedTermsByDoc(activeDoc.id).then(setTerms); else setTerms([]); }, [activeDoc?.id]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'split' | 'ledger' | 'cards'>('split');

  const refreshLocalState = async () => {
    const [d, h, c] = await Promise.all([getAllDocuments(), getAllQAHistory(), getAllKnowledgeCards()]);
    setDocs(d);
    setHistory(h);
    setCards(c);
    if (!activeDoc && d.length > 0) setActiveDoc(d[0]);
  };

  const { ask, loading, pendingApproval, approveOutgoing, keepLocalOnly } = useHybridQuery(async (item) => {
    await refreshLocalState();
    syncTelemetryToCloud({
      localExtractions: history.length + 1,
      cloudCalls: history.filter((x) => x.inferenceSource === 'IN_CLOUD').length + (item.inferenceSource === 'IN_CLOUD' ? 1 : 0),
      cacheHits: history.filter((x) => x.cacheHit).length + (item.cacheHit ? 1 : 0),
      leaksBlocked: history.filter((x) => x.leakGuardTriggered).length + (item.leakGuardTriggered ? 1 : 0),
      updatedAt: Date.now(),
    });
  });

  useEffect(() => {
    initFirebaseServices();
    checkLocalModelAvailability().then(setAvailability);
    refreshLocalState();

    const handleOnline = async () => {
      setIsOnline(true);
      const synced = await flushOfflineQueue();
      if (synced > 0) refreshLocalState();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (pendingApproval) setEditableQuery(pendingApproval.audit.sanitizedQuery);
  }, [pendingApproval]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      const pages = await extractPdfPages(file);
      const docId = crypto.randomUUID();
      const newDoc: LocalDocument = {
        id: docId,
        title: file.name,
        docType,
        pageCount: pages.length,
        uploadedAt: Date.now(),
      };
      const chunks = chunkPages(docId, pages);
      const terms = extractProtectedTerms(docId, pages);
      await saveDocumentBundle(newDoc, chunks, terms);
      await refreshLocalState();
      setActiveDoc(newDoc);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse PDF');
    }
  }

  async function loadSample(title: string, type: DocType, path: string) {
    setUploadError(null);
    try {
      const text = (await (await fetch(path)).text()).replace(/\s+/g, ' ').trim();
      const pages = [{ page: 1, text }];
      const docId = crypto.randomUUID();
      const newDoc: LocalDocument = { id: docId, title, docType: type, pageCount: 1, uploadedAt: Date.now() };
      await saveDocumentBundle(newDoc, chunkPages(docId, pages), extractProtectedTerms(docId, pages));
      await refreshLocalState();
      setActiveDoc(newDoc);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to load sample');
    }
  }

  const telemetry = {
    local: history.length,
    leaksBlocked: history.filter((h) => h.leakGuardTriggered).length,
    cloudCalls: history.filter((h) => h.inferenceSource === 'IN_CLOUD').length,
    cacheHits: history.filter((h) => h.cacheHit).length,
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 font-sans">
      <header className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Shield className="text-emerald-400" /> NeedToKnow
          </h1>
          <p className="text-sm text-slate-400">
            No personal identifiers leave your device—and you see every word that does.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 text-xs">
          <span className="px-3 py-1.5 rounded bg-emerald-950 border border-emerald-800 text-emerald-300">
            On-Device Runs: <strong>{telemetry.local}</strong>
          </span>
          <span className="px-3 py-1.5 rounded bg-amber-950 border border-amber-800 text-amber-300">
            Leaks Blocked: <strong>{telemetry.leaksBlocked}</strong>
          </span>
          <span className="px-3 py-1.5 rounded bg-sky-950 border border-sky-800 text-sky-300">
            Cloud Calls: <strong>{telemetry.cloudCalls}</strong>
          </span>
          <span className="px-3 py-1.5 rounded bg-purple-950 border border-purple-800 text-purple-300">
            Cache Hits: <strong>{telemetry.cacheHits}</strong>
          </span>
        </div>
      </header>

      <div className="max-w-6xl mx-auto mt-4 flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-lg p-3 text-sm">
        <div className="flex items-center gap-2">
          <Cpu className={availability === 'available' ? 'text-emerald-400' : 'text-amber-400'} size={18} />
          <span>
            On-Device Model (Chrome Gemini Nano): <strong>{availability}</strong>
            {downloadPct !== null && ` (${downloadPct}%)`}
          </span>
          {availability === 'downloadable' && (
            <button
              onClick={() => triggerModelDownload(setDownloadPct).then(() => checkLocalModelAvailability().then(setAvailability))}
              className="ml-2 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 rounded text-xs font-medium"
            >
              Download Model
            </button>
          )}
        </div>

        <div className="flex items-center gap-4">
          {!isOnline && (
            <span className="flex items-center gap-1 text-amber-400 text-xs font-medium">
              <WifiOff size={14} /> Offline Mode (Private answers work; cloud queues)
            </span>
          )}
          <select
            value={cloudMode}
            onChange={(e) => setCloudMode(e.target.value as CloudMode)}
            className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs"
          >
            <option value="auto">Cloud Mode: Auto (with Leak Guard)</option>
            <option value="ask">Cloud Mode: Always Ask</option>
            <option value="never">Cloud Mode: Never (100% Local)</option>
          </select>
        </div>
      </div>

      <section className="max-w-6xl mx-auto mt-6 grid md:grid-cols-3 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Upload size={16} /> Local Document Vault
            </h2>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocType)}
              className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs"
            >
              <option value="insurance">Health Insurance</option>
              <option value="lease">Rental Lease</option>
              <option value="employment">Employment Contract</option>
            </select>
          </div>
          <input
            type="file"
            accept="application/pdf"
            onChange={handleFileUpload}
            className="block w-full text-xs text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200 hover:file:bg-slate-700"
          />
          {uploadError && <p className="text-xs text-rose-400">{uploadError}</p>}
          <div className="flex flex-wrap gap-1">
            {SAMPLES.map((s) => (
              <button key={s.path} onClick={() => loadSample(s.title, s.type, s.path)} className="text-xs px-2 py-1 rounded bg-slate-800 text-slate-200 hover:bg-slate-700">{s.title}</button>
            ))}
          </div>
          <div className="space-y-1 max-h-28 overflow-y-auto">
            {docs.map((d) => (
              <button
                key={d.id}
                onClick={() => setActiveDoc(d)}
                className={`w-full text-left px-2.5 py-1.5 rounded text-xs flex justify-between ${
                  activeDoc?.id === d.id ? 'bg-emerald-900/50 border border-emerald-700' : 'bg-slate-800/50'
                }`}
              >
                <span className="truncate">{d.title}</span>
                <span className="text-slate-400">{d.pageCount}p</span>
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-lg p-4 flex flex-col justify-between gap-3">
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              activeDoc
                ? `Ask "${activeDoc.title}" anything (e.g., "Is my deductible normal, and what am I covered for?")`
                : 'Upload a text PDF first...'
            }
            className="w-full h-24 bg-slate-950 border border-slate-800 rounded p-3 text-sm focus:outline-none focus:border-emerald-500"
          />
          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-500">
              Information only, not legal, medical, or financial advice.
            </span>
            <button
              disabled={!activeDoc || !question.trim() || loading}
              onClick={() => { if (!activeDoc) return; setKept((k) => k + countIdentifiers(question, terms)); ask(activeDoc, question.trim(), cloudMode, availability === 'available'); }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 rounded text-sm font-medium"
            >
              {loading ? 'Splitting & Auditing...' : 'Ask Hybrid AI'}
            </button>
          </div>
        </div>
      </section>

      {activeDoc && (
        <section className="max-w-6xl mx-auto mt-4 space-y-4">
          <PrivacyTools doc={activeDoc} history={history} question={question} terms={terms} kept={kept} />
          <AuditPanel key={activeDoc.id} doc={activeDoc} />
          <ComparePanel docs={docs} />
          <RedTeamPanel terms={terms} />
        </section>
      )}

      <div className="max-w-6xl mx-auto mt-6 flex gap-2 border-b border-slate-800 pb-2 text-sm">
        <button onClick={() => setActiveTab('split')} className={`px-3 py-1 rounded ${activeTab === 'split' ? 'bg-slate-800 text-white' : 'text-slate-400'}`}>
          Split View ({history.length})
        </button>
        <button onClick={() => setActiveTab('ledger')} className={`px-3 py-1 rounded ${activeTab === 'ledger' ? 'bg-slate-800 text-white' : 'text-slate-400'}`}>
          Privacy Ledger
        </button>
        <button onClick={() => setActiveTab('cards')} className={`px-3 py-1 rounded ${activeTab === 'cards' ? 'bg-slate-800 text-white' : 'text-slate-400'}`}>
          Graduated Knowledge Cards ({cards.length})
        </button>
      </div>

      <main className="max-w-6xl mx-auto mt-4 space-y-4">
        {activeTab === 'split' &&
          history.map((item) => (
            <div key={item.id} className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="text-sm font-medium text-slate-200">Q: {item.question}</div>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="bg-emerald-950/30 border border-emerald-900/60 rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-emerald-400">
                    <span className="flex items-center gap-1 font-semibold">
                      <Lock size={14} /> Answered on Your Device
                    </span>
                    <span>{item.localLatencyMs} ms · Pages {item.sourcePages.join(', ') || '—'}</span>
                  </div>
                  <p className="text-sm text-slate-200 whitespace-pre-wrap">{item.privateAnswer}</p>
                </div>

                <div className="bg-sky-950/30 border border-sky-900/60 rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-sky-400">
                    <span className="flex items-center gap-1 font-semibold">
                      {item.cacheHit ? <Database size={14} /> : <Cloud size={14} />}
                      {item.cacheHit
                        ? 'Served from Local Knowledge Card (0 cloud calls)'
                        : item.status === 'queued_offline'
                        ? 'Queued for Cloud (Offline)'
                        : item.publicQuerySent
                        ? `Asked the Cloud (${item.cloudLatencyMs} ms)`
                        : '0 Cloud Calls Needed'}
                    </span>
                    {cloudBadge(item) && <span className="uppercase text-[10px] px-1.5 py-0.5 bg-slate-800 rounded">{cloudBadge(item)}</span>}
                  </div>
                  {item.publicQuerySent && (
                    <div className="text-xs bg-slate-950 border border-slate-800 rounded p-2 text-sky-300">
                      <strong>Exact sentence sent:</strong> "{item.publicQuerySent}"
                    </div>
                  )}
                  {item.matchedQuestion && <div className="text-xs bg-slate-950 border border-slate-800 rounded p-2 text-violet-300">Matched earlier question: "{item.matchedQuestion}" (answered locally, 0 cloud calls)</div>}
                  <p className="text-sm text-slate-200 whitespace-pre-wrap">
                    {stripMarkdown(item.cloudAnswer) || (item.status === 'queued_offline' ? 'Will resolve automatically when you reconnect.' : 'Answered completely locally.')}
                  </p>
                </div>
              </div>
            </div>
          ))}

        {activeTab === 'ledger' && (
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2">Time</th>
                  <th>Source</th>
                  <th>Leak Guard</th>
                  <th>Exact Outgoing Sentence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {history.filter((h) => h.publicQuerySent).map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 text-slate-400">{new Date(h.createdAt).toLocaleTimeString()}</td>
                    <td>{h.inferenceSource}</td>
                    <td>{h.leakGuardTriggered ? 'Blocked & Redacted' : 'Clean'}</td>
                    <td className="text-sky-300">{h.publicQuerySent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'cards' && (
          <div className="grid md:grid-cols-2 gap-4">
            {cards.map((c) => (
              <div key={c.id} className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-2">
                <div className="flex justify-between text-xs text-purple-300">
                  <span className="uppercase">{c.docType} · {c.jurisdiction}</span>
                  <span>Reused {c.hitCount}x</span>
                </div>
                <div className="text-sm font-medium">{c.generalizedQuestion}</div>
                <p className="text-xs text-slate-300">{c.benchmarkAnswer}</p>
              </div>
            ))}
          </div>
        )}
      </main>

      {pendingApproval && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-amber-700 rounded-xl max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center gap-2 text-amber-400 font-semibold">
              <AlertTriangle size={20} /> Fail-Closed Leak Guard
            </div>
            <p className="text-xs text-slate-300">
              Review the exact sentence before it leaves your device. Sensitive identifiers were flagged:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {pendingApproval.audit.matches.map((m, i) => (
                <span key={i} className="text-xs px-2 py-0.5 bg-rose-950 border border-rose-800 text-rose-300 rounded">
                  {m.span} ({m.reason})
                </span>
              ))}
            </div>
            <textarea
              value={editableQuery}
              onChange={(e) => setEditableQuery(e.target.value)}
              className="w-full h-24 bg-slate-950 border border-slate-700 rounded p-2.5 text-sm text-sky-200"
            />
            <div className="flex justify-end gap-2">
              <button onClick={keepLocalOnly} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded text-xs">
                Keep Local Only
              </button>
              <button
                onClick={() => approveOutgoing(editableQuery)}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded text-xs font-medium"
              >
                Approve & Send Redacted
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
