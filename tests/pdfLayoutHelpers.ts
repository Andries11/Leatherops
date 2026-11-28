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

/** Helvetica metrics as fractions of the font size: descenders hang this far below the baseline, capitals rise this far above it. */
export const DESCENT = 0.21;
export const CAP_HEIGHT = 0.72;
/** Comparisons ignore floating-point noise smaller than this many points. */
const EPS = 1e-6;

export interface Ink { left: number; right: number; bottom: number; top: number }

/**
 * THE one definition of where a text box puts ink, in PDF points with the y axis pointing UP:
 * left = x, right = x + width, bottom = baseline - descender, top = baseline + cap height.
 * Both the overlap check and the page-edge check use it, so every edge is measured the same way.
 */
export const inkBounds = (b: TextBox): Ink => ({ left: b.x, right: b.x + b.w, bottom: b.y - DESCENT * b.h, top: b.y + CAP_HEIGHT * b.h });

export type Edge = 'left' | 'right' | 'bottom' | 'top';

/** Which page edges the text's ink crosses into the `safe`-point margin (empty = fully inside the safe area). */
export function edgeViolations(b: TextBox, page: { width: number; height: number }, safe: number): Edge[] {
  const ink = inkBounds(b);
  const out: Edge[] = [];
  if (ink.left < safe - EPS) out.push('left');
  if (ink.right > page.width - safe + EPS) out.push('right');
  if (ink.bottom < safe - EPS) out.push('bottom');
  if (ink.top > page.height - safe + EPS) out.push('top');
  return out;
}

/** True if the two boxes' ink overlaps by more than floating-point noise (touching edges do not count). */
export const overlaps = (a: TextBox, b: TextBox): boolean => {
  const p = inkBounds(a), q = inkBounds(b);
  return p.left < q.right - EPS && q.left < p.right - EPS && p.bottom < q.top - EPS && q.bottom < p.top - EPS;
};

export const flatText = (pages: PageText[]): string => pages.flatMap(p => p.items.map(i => i.str)).join(' ').replace(/\s+/g, ' ');
export const count = (haystack: string, needle: string): number => haystack.split(needle).length - 1;
