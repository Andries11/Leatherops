import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/** The text of every page of a PDF file, joined with spaces. */
export async function pdfText(file: string): Promise<{ pages: number; text: string }> {
  const task = getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    text += content.items.map(i => ('str' in i ? i.str : '')).join(' ') + ' ';
  }
  const pages = doc.numPages;
  await task.destroy();
  return { pages, text: text.replace(/\s+/g, ' ').trim() };
}

/** Fails, quoting the offending words in context, if the text mentions VAT or tax (the product must never show either). */
export function assertNoTaxWording(text: string, label: string): void {
  const m = /\b(vat|tax)\b/i.exec(text);
  if (m) throw new Error(`${label} mentions "${m[0]}": ...${text.slice(Math.max(0, m.index - 40), m.index + 40)}...`);
}
