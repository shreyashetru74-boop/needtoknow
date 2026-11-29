// On-device models often wrap JSON in prose or code fences. Extract the first {...} block.
export function parseJsonLoose<T>(text: string): T {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('No JSON object in model output');
  return JSON.parse(m[0]) as T;
}
