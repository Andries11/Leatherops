// PDF layout: page size, clipping, overlap (§6.1/§6.2, §6.3 b and d).
// Split out of the old tests/pdfLayout.test.ts (ticket #71), tests moved word for word. Requirement: Technical Specification §6 and GitHub issue #3 (§6.1/§6.2, §6.3(b)(d)).
// Expected values come from the inputs in pdfLayoutFixtures.ts, not from the renderer's output.
import { describe, expect, it, beforeAll } from 'vitest';
import { PageText, TextBox, count, edgeViolations, flatText, inkBounds, overlaps } from './pdfLayoutHelpers';
import { A4, ITEMS, LONG_DESC_EVERY, NOTE_REPEATS, SAFE, TERMS_REPEATS, loadFixtures } from './pdfLayoutFixtures';

let long: PageText[], addr: PageText[], invoice: PageText[], overflow: PageText[];
beforeAll(async () => { ({ long, addr, invoice, overflow } = await loadFixtures()); });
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

