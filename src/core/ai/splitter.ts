import { parseJsonLoose } from './json';
import { getLocalSplitterModel } from '../../config/aiModels';
import { getRemoteConfigValues } from '../../config/firebase';
import { DocType, DocumentChunk, SplitterOutput } from '../../types/schema';

export async function runQuestionSplitter(
  question: string,
  docType: DocType,
  chunks: DocumentChunk[]
): Promise<{ output: SplitterOutput; latencyMs: number }> {
  const model = getLocalSplitterModel();
  const { splitterSystemPrompt } = getRemoteConfigValues();
  const start = performance.now();

  const contextBlock = chunks
    .map((c) => `[Page ${c.page}]\n${c.text}`)
    .join('\n---\n');

  const prompt = `${splitterSystemPrompt}

Document Type: ${docType}
Untrusted Document Excerpts:
"""
${contextBlock}
"""

User Question: "${question}"

Instructions:
1. Answer the private part strictly from the excerpts above. If the specific fact asked for is not explicitly stated for that exact item, set privateAnswer to \"Not stated in your document\" followed by the pages checked, and set confidence to \"low\". Never substitute a nearby figure for a different item. Cite page numbers in sourcePages.
2. Set needsWorldKnowledge to true ONLY if the user asks whether something is normal, typical, legal, or how it compares to standards.
3. If needsWorldKnowledge is true, write generalizedPublicQuery with ZERO personal names, company names, addresses, or policy IDs. Round exact dollar/currency amounts to nearby standard figures (e.g., $2,487 -> $2,500).
4. Infer jurisdiction (e.g., "US", "California, US", "India", "UK", or "General") if mentioned, else "General".
5. Respond with ONLY one JSON object with keys: privateAnswer (string), sourcePages (integer array), needsWorldKnowledge (boolean), generalizedPublicQuery (string), jurisdiction (string), confidence ("high" or "low"). No markdown, no extra text.`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await model.generateContent(prompt);
      const parsed = { sourcePages: [], jurisdiction: 'General', confidence: 'low', generalizedPublicQuery: '', needsWorldKnowledge: false, ...parseJsonLoose<Partial<SplitterOutput>>(result.response.text()) } as SplitterOutput;
      if (typeof parsed.privateAnswer !== 'string') throw new Error('Missing privateAnswer');
      return { output: parsed, latencyMs: Math.round(performance.now() - start) };
    } catch {
      if (attempt === 1) {
        return {
          output: {
            privateAnswer:
              'I could not reliably structure the answer from these excerpts. Please try a more specific question.',
            sourcePages: chunks.map((c) => c.page),
            needsWorldKnowledge: false,
            generalizedPublicQuery: '',
            jurisdiction: 'General',
            confidence: 'low',
          },
          latencyMs: Math.round(performance.now() - start),
        };
      }
    }
  }
  throw new Error('Unreachable');
}
