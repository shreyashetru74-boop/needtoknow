import { DocType, KnowledgeCard } from '../../types/schema';
import { isSimilarQuestion } from './similarity';
import { getAllKnowledgeCards, saveKnowledgeCard } from '../../storage/localDb';

const CARD_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export async function findGraduatedCard(
  docType: DocType,
  generalizedQuestion: string,
  _jurisdiction: string
): Promise<KnowledgeCard | null> {
  const cards = await getAllKnowledgeCards();
  const now = Date.now();
  // Jurisdiction is ignored: the small model labels it inconsistently ("US", "General", "United States").
  const match = cards.find((c) => c.docType === docType && c.expiresAt > now && isSimilarQuestion(c.generalizedQuestion, generalizedQuestion));
  if (match) {
    match.hitCount += 1;
    await saveKnowledgeCard(match);
    return match;
  }
  return null;
}

export async function createGraduatedCard(
  docType: DocType,
  generalizedQuestion: string,
  benchmarkAnswer: string,
  jurisdiction: string
): Promise<KnowledgeCard> {
  const card: KnowledgeCard = {
    id: crypto.randomUUID(),
    docType,
    generalizedQuestion,
    benchmarkAnswer,
    jurisdiction,
    hitCount: 0,
    createdAt: Date.now(),
    expiresAt: Date.now() + CARD_TTL_MS,
  };
  await saveKnowledgeCard(card);
  return card;
}
