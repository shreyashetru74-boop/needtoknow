export type ModelAvailability = 'available' | 'downloading' | 'downloadable' | 'unavailable';

interface ChromeLanguageModel {
  availability: () => Promise<ModelAvailability>;
  create: (opts?: {
    monitor?: (m: EventTarget) => void;
  }) => Promise<{ destroy?: () => void }>;
}

declare global {
  interface Window {
    LanguageModel?: ChromeLanguageModel;
  }
}

export async function checkLocalModelAvailability(): Promise<ModelAvailability> {
  if (!window.LanguageModel) return 'unavailable';
  try {
    return await window.LanguageModel.availability();
  } catch {
    return 'unavailable';
  }
}

export async function triggerModelDownload(onProgress: (pct: number) => void): Promise<boolean> {
  if (!window.LanguageModel) return false;
  try {
    const session = await window.LanguageModel.create({
      monitor(m: EventTarget) {
        m.addEventListener('downloadprogress', (e: Event) => {
          const loaded = (e as CustomEvent & { loaded?: number }).loaded ?? 0;
          onProgress(Math.round(loaded * 100));
        });
      },
    });
    session.destroy?.();
    return true;
  } catch {
    return false;
  }
}
