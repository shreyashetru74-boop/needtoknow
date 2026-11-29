import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface ExtractedPage {
  page: number;
  text: string;
}

export async function extractPdfPages(file: File): Promise<ExtractedPage[]> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pages: ExtractedPage[] = [];
  let totalChars = 0;

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    totalChars += text.length;
    pages.push({ page: i, text });
  }

  if (totalChars / Math.max(pdf.numPages, 1) < 50) {
    throw new Error(
      'Scanned or image-only PDF detected. v1 supports text-selectable PDFs only (no OCR).'
    );
  }

  return pages;
}
