import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface TextBox { str: string; x: number; y: number; w: number; h: number }
export interface PageText { width: number; height: number; items: TextBox[] }

/** Reads every page of a PDF into positioned text boxes (PDF units: points, origin bottom-left, y = text baseline). */
export async function readPdf(data: Buffer): Promise<PageText[]> {
  const task = getDocument({ data: new Uint8Array(data), useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  const pages: PageText[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const [x0, y0, x1, y1] = page.view;
    const content = await page.getTextContent();
    const items = content.items
      .filter((i): i is typeof i & { str: string; transform: number[]; width: number; height: number } => 'str' in i && i.str.trim() !== '')
      .map(i => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: i.height }));
    pages.push({ width: x1 - x0, height: y1 - y0, items });
  }
  await task.destroy();
  return pages;
}

/** The part of a text box that carries ink: from the baseline up to the cap height (about 0.72 em for Helvetica). */
export const ink = (b: TextBox) => ({ x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h * 0.72 });

export const overlaps = (a: TextBox, b: TextBox): boolean => {
  const p = ink(a), q = ink(b);
  return p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1;
};

export const flatText = (pages: PageText[]): string => pages.flatMap(p => p.items.map(i => i.str)).join(' ').replace(/\s+/g, ' ');
export const count = (haystack: string, needle: string): number => haystack.split(needle).length - 1;
