import { describe, it, expect } from 'vitest';
import { memoryApp, customerInput, productInput } from './helpers';
import type { QuoteInput } from '../src/domain/types';

// Ticket #51, owner decisions: Issue needs a customer, an expected production time and a production unit. The SUBJECT STAYS OPTIONAL
// (owner correction on PR #66: "Subject is not mandatory").
// A quote PDF (preview or save) needs a customer. "Save draft" needs none of them (it is a draft).
function draftWith(over: Partial<QuoteInput> = {}, withCustomer = true) {
  const app = memoryApp();
  const customer = app.customerService.create(customerInput());
  const product = app.productService.create(productInput());
  const draft = app.quoteService.createDraft({
    customerId: withCustomer ? customer.id : null, quoteDate: '2026-03-01', discountType: 'NONE', subject: 'Spring range',
    productionValue: '14', productionUnit: 'days', items: [{ productId: product.id, quantity: '10' }], ...over,
  });
  return { app, draft };
}

describe('mandatory quote fields (#51)', () => {
  it('a draft can be saved with NO customer, subject or production time', () => {
    const { draft } = draftWith({ subject: '', productionValue: '', productionUnit: '' }, false);
    expect(draft.status).toBe('DRAFT');
  });

  it('issuing works when customer, production time and unit are filled in, even with NO subject (subject is optional)', () => {
    const { app, draft } = draftWith({ subject: '' });
    expect(app.quoteService.issue(draft.id).status).toBe('ISSUED');
  });

  it.each([
    ['expected production time', { productionValue: '' }, 'Expected production time'],
    ['production unit', { productionUnit: '' }, 'Production unit'],
    ['an expected production time of only spaces', { productionValue: '   ' }, 'Expected production time'],
  ])('issuing without %s is refused and names the missing field', (_n, over, label) => {
    const { app, draft } = draftWith(over as Partial<QuoteInput>);
    expect(() => app.quoteService.issue(draft.id)).toThrow(label);
    expect(app.quoteService.get(draft.id).status).toBe('DRAFT'); // nothing was locked
  });

  it('issuing without a customer is refused and names the customer', () => {
    const { app, draft } = draftWith({}, false);
    expect(() => app.quoteService.issue(draft.id)).toThrow('Customer');
  });

  it('when several are missing, ONE message names them all', () => {
    const { app, draft } = draftWith({ subject: '', productionValue: '', productionUnit: '' }, false);
    let message = '';
    try { app.quoteService.issue(draft.id); } catch (e) { message = (e as Error).message; }
    for (const label of ['Customer', 'Expected production time', 'Production unit']) expect(message).toContain(label);
    expect(message).not.toContain('Subject'); // never asked for
  });

  it('a quote PDF (preview or save) is refused without a customer, and works with one', async () => {
    const noCustomer = draftWith({}, false);
    await expect(noCustomer.app.pdfService.renderQuote(noCustomer.draft.id)).rejects.toThrow('customer');
    const withCustomer = draftWith();
    const pdf = await withCustomer.app.pdfService.renderQuote(withCustomer.draft.id);
    expect(pdf.data.length).toBeGreaterThan(1000);
  });
});
