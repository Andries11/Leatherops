import { describe, it, expect } from 'vitest';
import { memoryApp } from './helpers';
import { seedDemoData } from '../scripts/lib/demoData';

// Ticket #55: the owner asked for mocked quotes with statuses, clients, products and prices in the database.
// Expected numbers below are counted/worked out by hand from the list in the ticket, not read from the output.
describe('demo data (#55)', () => {
  const app = memoryApp();
  const summary = seedDemoData(app);

  it('creates clients, products and materials', () => {
    expect(summary).toMatchObject({ customers: 8, products: 8, materials: 4 });
    expect(app.customerService.search('').length).toBe(7); // one of the 8 is inactive and hidden by default
  });

  it('has quotes in EVERY status and invoices in every status', () => {
    const quoteStatuses = new Set(app.quoteService.search('').map(q => q.status));
    for (const s of ['DRAFT', 'ISSUED', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'IN_PRODUCTION', 'COMPLETED', 'INVOICED']) expect(quoteStatuses.has(s as never), s).toBe(true);
    const invoiceStatuses = new Set(app.invoiceService.search('').map(i => i.status));
    for (const s of ['DRAFT', 'ISSUED', 'PAID', 'PARTIALLY_PAID', 'OVERDUE', 'CANCELLED']) expect(invoiceStatuses.has(s as never), s).toBe(true);
    expect(app.quoteService.search('').length).toBe(15);
  });

  it('prices are right: 10 x R450 less 10% = R4,050.00; 6 x R780 = R4,680.00', () => {
    const quotes = app.quoteService.search('');
    expect(quotes.find(q => q.subject === 'Belts for the spring range')?.finalTotal).toBe('4050.00');
    expect(quotes.find(q => q.subject === 'Boot resoles for the staff')?.finalTotal).toBe('4680.00');
  });

  it('a part-paid invoice shows 1 x R2,950.00 less R500.00 paid = R2,450.00 due', () => {
    const inv = app.invoiceService.search('').find(i => i.subject === 'Satchel (part paid)');
    expect(inv?.status).toBe('PARTIALLY_PAID');
    expect(inv?.balanceDue).toBe('2450.00');
  });
});
