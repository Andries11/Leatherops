// PDF layout: header repeat, totals, header (§6.3 a, b, c and §6 header).
// Split out of the old tests/pdfLayout.test.ts (ticket #71), tests moved word for word. Requirement: Technical Specification §6 and GitHub issue #3 (§6.3(a)(b)(c), §6 header).
// Expected values come from the inputs in pdfLayoutFixtures.ts, not from the renderer's output.
import { describe, expect, it, beforeAll } from 'vitest';
import { memoryApp } from './helpers';
import { PageText, edgeViolations, overlaps, readPdf } from './pdfLayoutHelpers';
import { A4, SAFE, loadFixtures } from './pdfLayoutFixtures';

let long: PageText[], addr: PageText[], invoice: PageText[];
beforeAll(async () => { ({ long, addr, invoice } = await loadFixtures()); });
describe('§6.3(a) item-table header repeats on continuation pages', () => {
  it('the long quote spans several pages', () => { expect(long.length).toBeGreaterThan(2); });
  it('every page that has item rows shows the column headings above its first item row', () => {
    expect(long.some(p => p.items.some(i => /^Item \d+$/.test(i.str)))).toBe(true); // sanity: the item rows were found
    for (const [n, p] of long.entries()) {
      const rows = p.items.filter(i => /^Item \d+$/.test(i.str));
      if (rows.length === 0) continue;
      const topRow = Math.max(...rows.map(r => r.y));
      // The column is headed "Price" by the owner's decision (ticket #49); the original specification section 6 says "rate".
      for (const heading of ['Item & Description', 'Qty', 'Price', 'Amount']) {
        const h = p.items.find(i => i.str === heading);
        expect(h, `page ${n + 1} is missing heading "${heading}"`).toBeDefined();
        expect(h!.y, `page ${n + 1}: "${heading}" must be above the first item row`).toBeGreaterThan(topRow);
      }
    }
  });
});

describe('§6.3(c) totals are kept together', () => {
  it('Sub Total, Discount and Total are on one page, in that top-to-bottom order', () => {
    const where = ['Sub Total', 'Discount', 'Total'].map(label => long.map((p, n) => ({ n, i: p.items.find(i => i.str === label) })).filter(x => x.i));
    for (const w of where) expect(w).toHaveLength(1);                           // each label appears exactly once
    expect(new Set(where.map(w => w[0].n)).size).toBe(1);                       // ...and all on the same page
    const [s, d, t] = where.map(w => w[0].i!.y);
    expect(s).toBeGreaterThan(d); expect(d).toBeGreaterThan(t);
  });
  it('invoice: Sub Total, Discount, Total, Payment Made, Balance Due on one page in order', () => {
    const labels = ['Sub Total', 'Discount (10%)', 'Total', 'Payment Made', 'Balance Due'];
    const found = labels.map(l => invoice.map((p, n) => ({ n, i: p.items.find(i => i.str === l) })).filter(x => x.i));
    for (const [k, f] of found.entries()) expect(f, labels[k]).toHaveLength(1);
    expect(new Set(found.map(f => f[0].n)).size).toBe(1);
    const ys = found.map(f => f[0].i!.y);
    expect([...ys].sort((a, b) => b - a)).toEqual(ys);
  });
});

describe('§6.3(b)(c)(d) totals behave at EVERY item count, including right at a page break', () => {
  // Fixed fixtures can accidentally leave plenty of room, so sweep 1..70 items to force the totals block against every possible page end.
  // The sweep is split into ranges so that each test stays well inside vitest's default 5 s limit on the slow Windows runner (issue #25);
  // the guard test below proves that together the ranges still cover every count from 1 to 70 exactly once.
  const SWEEP_RANGES: [from: number, to: number][] = [[1, 14], [15, 28], [29, 42], [43, 56], [57, 70]];

  it('the sweep ranges cover every item count from 1 to 70 exactly once', () => {
    const covered = SWEEP_RANGES.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => from + i));
    expect(covered).toEqual(Array.from({ length: 70 }, (_, i) => i + 1));
  });

  it.each(SWEEP_RANGES)('for %i to %i items: totals stay together on one page, inside the safe area, and never overlap anything', async (from, to) => {
    const app = memoryApp();
    const c = app.customerService.create({ name: 'Sweep Customer', companyName: '', phone: '', email: '', billingAddress: '1 Road', shippingAddress: '' });
    for (let n = from; n <= to; n++) {
      const items = Array.from({ length: n }, (_, i) => ({ name: `Item ${i + 1}`, unitPrice: '10', quantity: '1' }));
      const q = app.quoteService.createDraft({ customerId: c.id, quoteDate: '2026-03-01', discountType: 'FIXED', discountValue: '5', items });
      const pages = await readPdf((await app.pdfService.renderQuote(q.id)).data);

      const labelPages = ['Sub Total', 'Discount', 'Total'].map(l => pages.map((p, k) => (p.items.some(i => i.str === l) ? k : -1)).filter(k => k >= 0));
      for (const lp of labelPages) expect(lp, `${n} items: each total label appears on exactly one page`).toHaveLength(1);
      expect(new Set(labelPages.map(lp => lp[0])).size, `${n} items: totals split across pages`).toBe(1);

      for (const [k, p] of pages.entries()) {
        for (const i of p.items) expect(edgeViolations(i, p, SAFE), `${n} items, p${k + 1}: "${i.str}" crosses into the safe-area margin`).toEqual([]);
        for (let a = 0; a < p.items.length; a++) for (let b = a + 1; b < p.items.length; b++) {
          expect(overlaps(p.items[a], p.items[b]), `${n} items, p${k + 1}: "${p.items[a].str}" overlaps "${p.items[b].str}"`).toBe(false);
        }
      }
    }
  });
});

describe('§6 header: details upper-left, large title on the right', () => {
  it('quote: seller name top-left, QUOTE top-right and larger than all other text', () => {
    const p = long[0];
    const title = p.items.find(i => i.str === 'QUOTE')!;
    expect(title.x).toBeGreaterThan(A4.w / 2); expect(title.y).toBeGreaterThan(A4.h * 0.85);
    expect(title.h).toBeGreaterThanOrEqual(24);
    for (const i of p.items) if (i !== title) expect(i.h, `"${i.str}" must be smaller than the title`).toBeLessThan(title.h);
    const seller = addr[0].items.find(i => i.str === 'Hide & Seek Leatherworks')!;
    expect(seller.x).toBeLessThan(A4.w / 2); expect(seller.y).toBeGreaterThan(A4.h * 0.85);
  });
  it('invoice: INVOICE title top-right, seller top-left', () => {
    const p = invoice[0];
    const title = p.items.find(i => i.str === 'INVOICE')!;
    expect(title.x).toBeGreaterThan(A4.w / 2); expect(title.y).toBeGreaterThan(A4.h * 0.85);
    const seller = p.items.find(i => i.str === 'Hide & Seek Leatherworks')!;
    expect(seller.x).toBeLessThan(A4.w / 2); expect(seller.y).toBeGreaterThan(A4.h * 0.85);
  });
});

