import { getGenerativeModel, InferenceMode } from 'firebase/ai';
import { ai, getRemoteConfigValues } from './firebase';

export const CLOUD_MODEL = 'gemini-3.5-flash-lite'; // fallback; Remote Config key cloud_model overrides it

// IMPORTANT: in hybrid mode the SDK ignores model, tools, systemInstruction and generationConfig at the top level.
// Cloud options belong in inCloudParams; on-device options in onDeviceParams. The on-device calls here need none,
// so JSON output is requested in the prompt and parsed tolerantly (see core/ai/json.ts).
export const getLocalSplitterModel = () => getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE });
export const getLocalLeakAuditModel = () => getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE });

export function getCloudBenchmarkModel() {
  const { enableSearchGrounding, cloudModel } = getRemoteConfigValues();
  return getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: {
      model: cloudModel || CLOUD_MODEL,
      tools: enableSearchGrounding ? [{ googleSearch: {} }] : undefined,
      systemInstruction:
        'You answer general, anonymized benchmark questions about insurance, leases, or employment terms. Be concise, cite typical ranges, and reply in plain text with no Markdown symbols (no asterisks, no bullets), in at most four sentences, ending with a brief note: information, not legal, financial or medical advice.',
    },
  });
}

// Structured numeric estimates for the Fairness Scorecard (no user data is ever included in these prompts).
export function getCloudJsonModel() {
  const { cloudModel } = getRemoteConfigValues();
  return getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: cloudModel || CLOUD_MODEL, systemInstruction: 'You return only valid JSON with numeric estimates. No prose.', generationConfig: { responseMimeType: 'application/json' } },
  });
}

// Short neutral negotiation note with placeholders only (real values are filled in locally).
export function getCloudLetterModel() {
  const { cloudModel } = getRemoteConfigValues();
  return getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: cloudModel || CLOUD_MODEL, systemInstruction: 'Write a short, polite, neutral note of at most 120 words using only the placeholders [NAME], [COUNTERPARTY], [YOUR_VALUE] and [TYPICAL_RANGE]. Never invent names, figures, laws or statutes. Plain text, no Markdown.' },
  });
}
