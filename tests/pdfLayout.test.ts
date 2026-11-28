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
import { PageText, count, flatText, overlaps, readPdf } from './pdfLayoutHelpers';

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

async function invoicePdf() {
  const app = memoryApp();
  app.settingsService.update({ ...app.settingsService.load(), businessName: 'Hide & Seek Leatherworks', bankingDetails: 'FNB 6200 0000 000' });
  const { quote } = acceptedQuote(app, { discountType: 'PERCENT', discountValue: '10' });
  const inv = app.invoiceService.convertFromQuote(quote.id);
  app.invoiceService.changeStatus(inv.id, 'ISSUED');
  app.invoiceService.recordPayment(inv.id, '1000');
  return readPdf((await app.pdfService.renderInvoice(inv.id)).data);
}

let long: PageText[], addr: PageText[], invoice: PageText[];
beforeAll(async () => { long = await longQuote(); addr = (await longAddressQuote()).pages; invoice = await invoicePdf(); });
const fixtures = () => [['long multi-page quote', long], ['long address/notes quote', addr], ['invoice', invoice]] as const;

describe('§6.1/§6.2 page size', () => {
  it('every page of every document is A4 portrait (595.28 x 841.89 pt)', () => {
    for (const [name, pages] of fixtures()) for (const p of pages) { expect(p.width, name).toBeCloseTo(A4.w, 1); expect(p.height, name).toBeCloseTo(A4.h, 1); }
  });
});

describe('§6.3(d) nothing is clipped', () => {
  it('all text sits inside the 0.5 in safe area on every page', () => {
    for (const [name, pages] of fixtures()) pages.forEach((p, n) => p.items.forEach(i => {
      const where = `${name} p${n + 1} "${i.str.slice(0, 30)}"`;
      expect(i.x, where).toBeGreaterThanOrEqual(SAFE); expect(i.x + i.w, where).toBeLessThanOrEqual(A4.w - SAFE);
      expect(i.y, where).toBeGreaterThanOrEqual(SAFE); expect(i.y + i.h * 0.72, where).toBeLessThanOrEqual(A4.h - SAFE);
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

describe('§6.3(b) no text overlaps other text', () => {
  it.each([['long multi-page quote'], ['long address/notes quote'], ['invoice']])('%s: no two text boxes overlap on any page', name => {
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
      for (const heading of ['Item & Description', 'Qty', 'Rate', 'Amount']) {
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
  it('for 1 to 70 items: totals stay together on one page, inside the safe area, and never overlap anything', async () => {
    const app = memoryApp();
    const c = app.customerService.create({ name: 'Sweep Customer', companyName: '', phone: '', email: '', billingAddress: '1 Road', shippingAddress: '' });
    for (let n = 1; n <= 70; n++) {
      const items = Array.from({ length: n }, (_, i) => ({ name: `Item ${i + 1}`, unitPrice: '10', quantity: '1' }));
      const q = app.quoteService.createDraft({ customerId: c.id, quoteDate: '2026-03-01', discountType: 'FIXED', discountValue: '5', items });
      const pages = await readPdf((await app.pdfService.renderQuote(q.id)).data);

      const labelPages = ['Sub Total', 'Discount', 'Total'].map(l => pages.map((p, k) => (p.items.some(i => i.str === l) ? k : -1)).filter(k => k >= 0));
      for (const lp of labelPages) expect(lp, `${n} items: each total label appears on exactly one page`).toHaveLength(1);
      expect(new Set(labelPages.map(lp => lp[0])).size, `${n} items: totals split across pages`).toBe(1);

      for (const [k, p] of pages.entries()) {
        for (const i of p.items) {
          expect(i.y, `${n} items, p${k + 1}: "${i.str}" too close to the bottom edge`).toBeGreaterThanOrEqual(SAFE);
          expect(i.y + i.h * 0.72, `${n} items, p${k + 1}: "${i.str}" too close to the top edge`).toBeLessThanOrEqual(A4.h - SAFE);
        }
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
