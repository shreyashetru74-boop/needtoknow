import { DocumentChunk } from '../../types/schema';
import { ExtractedPage } from './extractor';

export function chunkPages(docId: string, pages: ExtractedPage[], wordsPerChunk = 400, overlap = 60): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  let idx = 0;

  for (const { page, text } of pages) {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    for (let start = 0; start < words.length; start += wordsPerChunk - overlap) {
      const slice = words.slice(start, start + wordsPerChunk).join(' ');
      chunks.push({
        id: `${docId}_c${idx++}`,
        docId,
        page,
        text: slice,
      });
      if (start + wordsPerChunk >= words.length) break;
    }
  }
  return chunks;
}

function tokenize(str: string): string[] {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

export function retrieveTopChunks(query: string, chunks: DocumentChunk[], topK = 3): DocumentChunk[] {
  if (chunks.length <= topK) return chunks;

  const queryTerms = tokenize(query);
  const docsTokens = chunks.map((c) => tokenize(c.text));
  const avgdl = docsTokens.reduce((sum, t) => sum + t.length, 0) / chunks.length;
  const k1 = 1.5;
  const b = 0.75;

  const df: Record<string, number> = {};
  for (const term of new Set(queryTerms)) {
    df[term] = docsTokens.filter((tokens) => tokens.includes(term)).length;
  }

  const scored = chunks.map((chunk, i) => {
    const tokens = docsTokens[i];
    const dl = tokens.length;
    let score = 0;

    for (const term of queryTerms) {
      const tf = tokens.filter((t) => t === term).length;
      if (tf === 0) continue;
      const idf = Math.log((chunks.length - (df[term] || 0) + 0.5) / ((df[term] || 0) + 0.5) + 1);
      score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (dl / avgdl))));
    }
    return { chunk, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((s) => s.chunk);
}
