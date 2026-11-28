import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { acceptedQuote, memoryApp } from './helpers';

const FORBIDDEN = /\b(vat|tax|taxes|taxable|tax[-_ ]?inclusive|tax[-_ ]?exclusive)/i;
const BRANDING = /zoho/i;

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    statSync(p).isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
}

describe('VAT/tax exclusion (spec §3.1, NFR-08)', () => {
  it('schema has no vat/tax tables or columns', () => {
    const app = memoryApp();
    const rows = app.database.raw.prepare("SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL").all() as { name: string; sql: string }[];
    for (const r of rows) {
      expect(r.name, `object ${r.name}`).not.toMatch(FORBIDDEN);
      expect(r.sql, `sql of ${r.name}`).not.toMatch(FORBIDDEN);
    }
  });

  it('stored quote and invoice DTO keys contain no vat/tax', () => {
    const app = memoryApp();
    const { quote } = acceptedQuote(app);
    const invoice = app.invoiceService.convertFromQuote(quote.id);
    const keys = (o: unknown): string[] => (o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => [k, ...keys(v)]) : []);
    for (const k of [...keys(app.quoteService.get(quote.id)), ...keys(invoice)]) expect(k).not.toMatch(FORBIDDEN);
  });

  it('quote and invoice PDF text contains no vat/tax wording or third-party branding', () => {
    const app = memoryApp();
    app.settingsService.update({ ...app.settingsService.load(), businessName: 'Hide & Seek Leather', bankingDetails: 'FNB 123456', defaultDepositText: '50% deposit to start' });
    const { quote } = acceptedQuote(app, { discountType: 'PERCENT', discountValue: '10', notes: 'Thanks', terms: 'Pay within 7 days' });
    const invoice = app.invoiceService.convertFromQuote(quote.id);
    for (const model of [app.pdfService.quoteModel(quote.id), app.pdfService.invoiceModel(invoice.id)]) {
      const text = JSON.stringify(model);
      expect(text).not.toMatch(FORBIDDEN);
      expect(text).not.toMatch(BRANDING);
    }
  });

  it('source code and UI files contain no vat/tax (outside the rule comments and this test)', () => {
    const files = walk('src').filter(f => /\.(ts|html|css)$/.test(f));
    const allowedComment = /(spec §|NFR-08|no vat|vat\/tax|VAT-free|Deliberately has no|no tax|no VAT)/i;
    const offenders: string[] = [];
    for (const f of files) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (FORBIDDEN.test(line) && !allowedComment.test(line)) offenders.push(`${f}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
