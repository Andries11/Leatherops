import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Database } from '../src/infra/Database';
import { AppContainer } from '../src/main/AppContainer';
import type { Clock } from '../src/domain/Clock';
import type { QuoteInput } from '../src/domain/types';

export class FixedClock implements Clock {
  constructor(public date = '2026-03-01') {}
  today() { return this.date; }
}

export function memoryApp(clock: Clock = new FixedClock()) {
  const db = new Database(':memory:');
  db.open();
  return new AppContainer(db, undefined, clock);
}

export function tempDir(): string { return mkdtempSync(join(tmpdir(), 'lq-test-')); }

export function fileApp(path: string, clock: Clock = new FixedClock()) {
  const db = new Database(path);
  db.open();
  return new AppContainer(db, undefined, clock);
}

export const customerInput = (over = {}) => ({
  name: 'Thandi Nkosi', companyName: 'Nkosi Saddlery', phone: '082 555 0100', email: 'thandi@example.com',
  billingAddress: '12 Tannery Rd\nCape Town', shippingAddress: '', ...over,
});

export const productInput = (over = {}) => ({
  name: 'Leather Belt', description: 'Full-grain, hand stitched', defaultUnitPrice: '450.00', unitLabel: 'each',
  defaultProductionValue: '14', defaultProductionUnit: 'days', ...over,
});

/** Creates a customer + product and a 10 x R450 draft quote. */
export function seedQuote(app: AppContainer, over: Partial<QuoteInput> = {}) {
  const customer = app.customerService.create(customerInput());
  const product = app.productService.create(productInput());
  const quote = app.quoteService.createDraft({
    customerId: customer.id, quoteDate: '2026-03-01', discountType: 'NONE',
    items: [{ productId: product.id, quantity: '10' }], productionValue: '14', productionUnit: 'days', ...over,
  });
  return { customer, product, quote };
}

/** Quote taken all the way to ACCEPTED, ready to convert. */
export function acceptedQuote(app: AppContainer, over: Partial<QuoteInput> = {}) {
  const seeded = seedQuote(app, over);
  app.quoteService.issue(seeded.quote.id);
  app.quoteService.changeStatus(seeded.quote.id, 'ACCEPTED');
  return seeded;
}
