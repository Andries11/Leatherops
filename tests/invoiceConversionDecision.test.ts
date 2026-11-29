// Owner decision on #4: a quote may become an invoice from ACCEPTED, IN_PRODUCTION and COMPLETED (not only ACCEPTED), because staff invoice once the work is done.
//   V1 The list of invoiceable statuses is exactly those three.
//   V2 Conversion works from each of the three, and is refused from DRAFT, ISSUED, REJECTED and EXPIRED.
//   V3 docs/DECISIONS.md records the decision, so the spec wording ("only from an accepted quote") is not "fixed" later by mistake.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { INVOICEABLE_QUOTE_STATUSES } from '../src/domain/StatusRules';
import { acceptedQuote, memoryApp, seedQuote } from './helpers';

describe('quote to invoice (#4 decision)', () => {
  it('V1 exactly ACCEPTED, IN_PRODUCTION and COMPLETED', () => {
    expect([...INVOICEABLE_QUOTE_STATUSES].sort()).toEqual(['ACCEPTED', 'COMPLETED', 'IN_PRODUCTION']);
  });
  it.each([['ACCEPTED', []], ['IN_PRODUCTION', ['IN_PRODUCTION']], ['COMPLETED', ['IN_PRODUCTION', 'COMPLETED']]])('V2 converts from %s', (_s, steps) => {
    const app = memoryApp(); const { quote } = acceptedQuote(app);
    for (const s of steps) app.quoteService.changeStatus(quote.id, s as never);
    expect(app.invoiceService.convertFromQuote(quote.id).sourceQuoteId).toBe(quote.id);
  });
  it.each([['DRAFT'], ['ISSUED'], ['REJECTED'], ['EXPIRED']])('V2 refuses to convert from %s', status => {
    const app = memoryApp(); const { quote } = seedQuote(app);
    if (status !== 'DRAFT') { app.quoteService.issue(quote.id); if (status !== 'ISSUED') app.quoteService.changeStatus(quote.id, status as never); }
    expect(() => app.invoiceService.convertFromQuote(quote.id)).toThrow();
  });
  it('V3 the decision is written down', () => {
    expect(readFileSync('docs/DECISIONS.md', 'utf8')).toMatch(/Quote to invoice[\s\S]{0,400}ACCEPTED, IN_PRODUCTION and COMPLETED/);
  });
});
