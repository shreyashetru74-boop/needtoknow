import { getCloudLetterModel } from '../../config/aiModels';
import { setLastPayload } from '../payload';
import { stripMarkdown } from '../ai/text';
import type { Zone } from './verdict';
const PHRASE: Record<Zone, string> = { above: 'above the typical range', below: 'below the typical range', high: 'at the high end of the typical range', low: 'at the low end of the typical range', mid: 'within the typical range' };
// The cloud sees the clause name, region and its own typical range, plus one bit: above or below. Never your value, name or counterparty.
export async function draftTemplate(docType: string, region: string, label: string, direction: Zone, rangeText: string) {
  const prompt = `Document type: ${docType}. Region: ${region}. Clause: ${label}. The person's value is ${PHRASE[direction]} (${rangeText}). Write a short, polite note asking whether this term can be adjusted. Use only the placeholders [NAME], [COUNTERPARTY], [YOUR_VALUE], [TYPICAL_RANGE].`;
  setLastPayload('Pushback note request', prompt);
  const res = await getCloudLetterModel().generateContent(prompt);
  return { prompt, template: stripMarkdown(res.response.text()) };
}
