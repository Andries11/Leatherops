// Requirements under test: Technical Specification §6 "PDF Output Specification" and GitHub issue #3.
//   §6 Header      business details upper-left, large QUOTE / INVOICE title on the right
//   §6.1/§6.2      A4 portrait
//   §6.3 (a)       repeat the item-table header on continuation pages
//   §6.3 (b)       prevent totals and notes from overlapping item rows
//   §6.3 (c)       keep totals together where practical
//   §6.3 (d)       render long addresses, notes and descriptions without clipping
// Expected values come from the inputs below (e.g. exactly 70 items, a phrase repeated 120 times), not from the renderer's output.
import { describe, expect, it, beforeAll } from 'vitest';
import { acceptedQuote, memoryApp } from './helpers';
import { PageText, TextBox, count, edgeViolations, flatText, inkBounds, overlaps, readPdf } from './pdfLayoutHelpers';

const A4 = { w: 595.28, h: 841.89 };
const SAFE = 36; // 0.5 inch printable-area margin: nothing may be closer to a page edge than this, or it can be clipped when printed

// ---- fixtures ----
const ITEMS = 70, LONG_DESC_EVERY = 7, TERMS_REPEATS = 120;
const LONG_DESC = 'A long description line. ';

async function longQuote() {
  const app = memoryApp();
  const c = app.customerService.create({ name: 'Bulk Buyer', companyName: '', phone: '', email: '', billingAddress: '1 Road', shippingAddress: '' });
  const items = Array.from({ length: ITEMS }, (_, i) => ({ name: `Item ${i + 1}`, description: LONG_DESC.repeat(i % LONG_DESC_EVERY === 0 ? 12 : 1).trim(), unitPrice: '10', quantity: '2' }));
  const q = app.quoteService.createDraft({ customerId: c.id, quoteDate: '2026-03-01', discountType: 'FIXED', discountValue: '100', items, terms: 'Long terms. '.repeat(TERMS_REPEATS).trim(), notes: 'Please read the notes.' });
  return readPdf((await app.pdfService.renderQuote(q.id)).data);
}

async function longAddressQuote() {
  const app = memoryApp();
  app.settingsService.update({ ...app.settingsService.load(), businessName: 'Hide & Seek Leatherworks', address: Array.from({ length: 6 }, (_, i) => `Seller address line ${i + 1}`).join('\n') });
  const billing = Array.from({ length: 10 }, (_, i) => `Billing address line number ${i + 1} with extra words to force wrapping across the column`).join('\n');
  const shipping = Array.from({ length: 8 }, (_, i) => `Shipping address line number ${i + 1} also quite long and wordy`).join('\n');
  const c = app.customerService.create({ name: 'Long Address Customer', companyName: 'Very Long Company Name (Pty) Ltd t/a Something Else Entirely', phone: '', email: '', billingAddress: billing, shippingAddress: shipping });
  const q = app.quoteService.createDraft({ customerId: c.id, quoteDate: '2026-03-01', subject: 'A rather long subject line that goes on and on to test wrapping of the subject', discountType: 'NONE',
    items: [{ name: 'Saddle bag with a deliberately long product name to test wrapping in the item column', description: 'Describe '.repeat(60).trim(), unitPrice: '2850', quantity: '4' }], notes: 'Note '.repeat(80).trim() });
  return { pages: await readPdf((await app.pdfService.renderQuote(q.id)).data) };
}

/** Notes long enough to run right down to the bottom margin and flow onto further pages (spec 6.3(d): long notes, no clipping). */
const NOTE_REPEATS = 500;
async function overflowingNotesQuote() {
  const app = memoryApp();
  const c = app.customerService.create({ name: 'Notes Customer', companyName: '', phone: '', email: '', billingAddress: '1 Road', shippingAddress: '' });
  const q = app.quoteService.createDraft({ customerId: c.id, quoteDate: '2026-03-01', discountType: 'NONE', items: [{ name: 'One item', unitPrice: '10', quantity: '1' }], notes: 'Overflowing note text. '.repeat(NOTE_REPEATS).trim() });
  return readPdf((await app.pdfService.renderQuote(q.id)).data);
}

async function invoicePdf() {
  const app = memoryApp();
  app.settingsService.update({ ...app.settingsService.load(), businessName: 'Hide & Seek Leatherworks', bankingDetails: 'FNB 6200 0000 000' });
  const { quote } = acceptedQuote(app, { discountType: 'PERCENT', discountValue: '10' });
  const inv = app.invoiceService.convertFromQuote(quote.id);
  app.invoiceService.changeStatus(inv.id, 'ISSUED');
  app.invoiceService.recordPayment(inv.id, '1000');
  return readPdf((await app.pdfService.renderInvoice(inv.id)).data);
}

let long: PageText[], addr: PageText[], invoice: PageText[], overflow: PageText[];
beforeAll(async () => { long = await longQuote(); addr = (await longAddressQuote()).pages; invoice = await invoicePdf(); overflow = await overflowingNotesQuote(); });
const fixtures = () => [['long multi-page quote', long], ['long address/notes quote', addr], ['invoice', invoice], ['notes that overflow onto further pages', overflow]] as const;

describe('§6.1/§6.2 page size', () => {
  it('every page of every document is A4 portrait (595.28 x 841.89 pt)', () => {
    for (const [name, pages] of fixtures()) for (const p of pages) { expect(p.width, name).toBeCloseTo(A4.w, 1); expect(p.height, name).toBeCloseTo(A4.h, 1); }
  });
});

describe('§6.3(d) nothing is clipped', () => {
  it('all text sits inside the 0.5 in safe area on every page', () => {
    for (const [name, pages] of fixtures()) pages.forEach((p, n) => p.items.forEach(i => {
      expect(edgeViolations(i, p, SAFE), `${name} p${n + 1} "${i.str.slice(0, 30)}" crosses into the safe-area margin`).toEqual([]);
    }));
  });
  it('all 70 items, every long description and all 120 repeats of the long terms are present in full', () => {
    const t = flatText(long);
    const itemBoxes = long.flatMap(p => p.items.map(i => i.str));
    for (let n = 1; n <= ITEMS; n++) expect(itemBoxes.filter(str => str === `Item ${n}`), `Item ${n} appears exactly once`).toHaveLength(1);
    const descriptions = Array.from({ length: ITEMS }, (_, i) => (i % LONG_DESC_EVERY === 0 ? 12 : 1)).reduce((a, b) => a + b, 0);
    expect(count(t, 'A long description line.')).toBe(descriptions);
    expect(count(t, 'Long terms.')).toBe(TERMS_REPEATS);
    expect(t).toContain('Please read the notes.');
  });
  it('500 repeats of a long note flowing over several pages are all present (nothing cut off at the bottom margin)', () => {
    expect(overflow.length).toBeGreaterThan(1);
    expect(count(flatText(overflow), 'Overflowing note text.')).toBe(NOTE_REPEATS);
  });
  it('every line of a 10-line billing address, 8-line shipping address, 6-line seller address and long text appears', () => {
    const t = flatText(addr);
    for (let i = 1; i <= 10; i++) expect(t, `billing ${i}`).toContain(`Billing address line number ${i} with extra words to force wrapping across the column`);
    for (let i = 1; i <= 8; i++) expect(t, `shipping ${i}`).toContain(`Shipping address line number ${i} also quite long and wordy`);
    for (let i = 1; i <= 6; i++) expect(t, `seller ${i}`).toContain(`Seller address line ${i}`);
    expect(count(t, 'Describe')).toBe(60);
    expect((t.match(/\bNote\b/g) ?? []).length).toBe(80); // the notes text is the word "Note" repeated 80 times
    expect(t).toContain('A rather long subject line that goes on and on to test wrapping of the subject');
  });
});

describe('the safe-area check itself, proven on synthetic boxes (PR #12 review)', () => {
  // A 10 pt text box 50 pt wide. Ink = from baseline - 0.21 em (descenders) up to baseline + 0.72 em (cap height). PDF y axis points UP.
  const page = { width: A4.w, height: A4.h };
  const box = (over: Partial<TextBox>): TextBox => ({ str: 't', x: 100, y: 400, w: 50, h: 10, ...over });
  const edges = (b: TextBox) => edgeViolations(b, page, SAFE);

  it('ink bounds: left = x, right = x + width, bottom = baseline - descender, top = baseline + cap height', () => {
    expect(inkBounds(box({ x: 100, y: 400 }))).toEqual({ left: 100, right: 150, bottom: 400 - 2.1, top: 400 + 7.2 });
  });
  it('a box well inside the page has no violations', () => { expect(edges(box({}))).toEqual([]); });

  it('LEFT: exactly on the safe line passes; 0.1 pt over is flagged left only', () => {
    expect(edges(box({ x: 36 }))).toEqual([]);
    expect(edges(box({ x: 35.9 }))).toEqual(['left']);
  });
  it('RIGHT: right ink edge exactly on the safe line passes; 0.1 pt over is flagged right only', () => {
    expect(edges(box({ x: A4.w - SAFE - 50 }))).toEqual([]);
    expect(edges(box({ x: A4.w - SAFE - 50 + 0.1 }))).toEqual(['right']);
  });
  it('BOTTOM: descender exactly on the safe line passes; 0.1 pt lower is flagged bottom only (uses the descender, not the bare baseline)', () => {
    expect(edges(box({ y: SAFE + 2.1 }))).toEqual([]);
    expect(edges(box({ y: SAFE + 2.1 - 0.1 }))).toEqual(['bottom']);
    expect(edges(box({ y: SAFE + 1 }))).toEqual(['bottom']); // baseline is inside the margin but the descenders are not
  });
  it('TOP: cap height exactly on the safe line passes; 0.1 pt higher is flagged top only', () => {
    expect(edges(box({ y: A4.h - SAFE - 7.2 }))).toEqual([]);
    expect(edges(box({ y: A4.h - SAFE - 7.2 + 0.1 }))).toEqual(['top']);
  });
  it('guards against a reversed or omitted axis: text hugging one edge is flagged for THAT edge and no other', () => {
    expect(edges(box({ y: 790 }))).toEqual([]);             // high on the page but still inside: must not be flagged "bottom"
    expect(edges(box({ y: 790 + 20 }))).toEqual(['top']);   // not "bottom"
    expect(edges(box({ y: 20 }))).toEqual(['bottom']);      // not "top"
    expect(edges(box({ x: 10 }))).toEqual(['left']);        // not "right"
    expect(edges(box({ x: 560 }))).toEqual(['right']);      // not "left"
  });
  it('a box that breaks two edges reports both', () => { expect(edges(box({ x: 10, y: 20 })).sort()).toEqual(['bottom', 'left']); });
  it('text fully off the page is flagged', () => { expect(edges(box({ x: -100, y: -50 })).length).toBeGreaterThan(0); });
  it('overlap uses the same ink bounds: touching boxes do not overlap, a 0.1 pt intrusion does', () => {
    const a = box({ x: 100, y: 400, w: 50 });
    expect(overlaps(a, box({ x: 150, y: 400 }))).toBe(false);         // side by side, touching
    expect(overlaps(a, box({ x: 149.9, y: 400 }))).toBe(true);
    expect(overlaps(a, box({ x: 100, y: 400 + 7.2 + 2.1 }))).toBe(false); // stacked: this line's cap top meets the next line's descender
    expect(overlaps(a, box({ x: 100, y: 400 + 7.2 + 2.1 - 0.1 }))).toBe(true);
  });
});

describe('§6.3(b) no text overlaps other text', () => {
  it.each([['long multi-page quote'], ['long address/notes quote'], ['invoice'], ['notes that overflow onto further pages']])('%s: no two text boxes overlap on any page', name => {
    const pages = fixtures().find(f => f[0] === name)![1];
    pages.forEach((p, n) => {
      for (let a = 0; a < p.items.length; a++) for (let b = a + 1; b < p.items.length; b++) {
        expect(overlaps(p.items[a], p.items[b]), `${name} p${n + 1}: "${p.items[a].str}" overlaps "${p.items[b].str}"`).toBe(false);
      }
    });
  });
  it('totals sit below every item row on their page (never over the item rows)', () => {
    const totalsPage = long.findIndex(p => p.items.some(i => i.str === 'Sub Total'));
    const sub = long[totalsPage].items.find(i => i.str === 'Sub Total')!;
    for (const i of long[totalsPage].items.filter(i => /^Item \d+$/.test(i.str))) expect(i.y, `${i.str} must be above the totals`).toBeGreaterThan(sub.y);
  });
});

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
