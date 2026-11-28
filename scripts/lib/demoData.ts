import type { AppContainer } from '../../src/main/AppContainer';
import type { QuoteInput, QuoteStatus, InvoiceStatus } from '../../src/domain/types';

/** What was created, so the caller (and the tests) can see it. */
export interface DemoSummary { customers: number; products: number; materials: number; quotes: Record<string, number>; invoices: Record<string, number> }

const CUSTOMERS = [
  { name: 'Thandi Nkosi', companyName: 'Nkosi Saddlery', phone: '082 555 0101', email: 'thandi@example.com', billingAddress: '12 Tannery Rd\nCape Town\n8001', shippingAddress: '' },
  { name: 'Pieter van Wyk', companyName: 'Van Wyk Boots', phone: '083 555 0102', email: 'pieter@example.com', billingAddress: '4 Kerk St\nStellenbosch\n7600', shippingAddress: '9 Depot Rd\nStellenbosch' },
  { name: 'Lerato Mokoena', companyName: 'Mokoena Bags & Co', phone: '071 555 0103', email: 'lerato@example.com', billingAddress: '88 Vilakazi St\nSoweto\n1804', shippingAddress: '' },
  { name: 'Johan Botha', companyName: '', phone: '084 555 0104', email: 'johan@example.com', billingAddress: '17 Protea Ave\nPretoria\n0002', shippingAddress: '' },
  { name: 'Aisha Patel', companyName: 'Patel Interiors', phone: '072 555 0105', email: 'aisha@example.com', billingAddress: '3 Marine Dr\nDurban\n4001', shippingAddress: '3 Marine Dr (loading bay)\nDurban' },
  { name: 'Sipho Dlamini', companyName: 'Dlamini Outfitters', phone: '073 555 0106', email: 'sipho@example.com', billingAddress: '56 Main Rd\nGqeberha\n6001', shippingAddress: '' },
  { name: 'Emma Jacobs', companyName: '', phone: '074 555 0107', email: 'emma@example.com', billingAddress: '21 Oak Lane\nBloemfontein\n9301', shippingAddress: '' },
  { name: 'Old Customer (inactive)', companyName: 'Closed Down Ltd', phone: '', email: '', billingAddress: '1 Nowhere Rd\nKimberley', shippingAddress: '', active: false },
];

const MATERIALS = [
  { name: 'Full-grain hide (per sq ft)', description: 'Vegetable tanned', unitOfMeasure: 'sq ft', currentUnitCost: '38.00' },
  { name: 'Waxed thread', description: '', unitOfMeasure: 'm', currentUnitCost: '0.80' },
  { name: 'Brass buckle', description: '30mm', unitOfMeasure: 'each', currentUnitCost: '24.00' },
  { name: 'Edge paint', description: '', unitOfMeasure: 'ml', currentUnitCost: '0.45' },
];

// name, description, price, unit, production
const PRODUCTS = [
  { name: 'Leather Belt', description: 'Full-grain, hand stitched', defaultUnitPrice: '450.00', unitLabel: 'each', defaultProductionValue: '14', defaultProductionUnit: 'days' },
  { name: 'Saddle Bag', description: 'Pair, waxed thread', defaultUnitPrice: '1850.00', unitLabel: 'pair', defaultProductionValue: '3', defaultProductionUnit: 'weeks' },
  { name: 'Wallet', description: 'Bifold, 6 card slots', defaultUnitPrice: '320.00', unitLabel: 'each', defaultProductionValue: '7', defaultProductionUnit: 'days' },
  { name: 'Dog Collar', description: 'Brass hardware', defaultUnitPrice: '260.00', unitLabel: 'each', defaultProductionValue: '5', defaultProductionUnit: 'days' },
  { name: 'Boot Resole', description: 'Per pair', defaultUnitPrice: '780.00', unitLabel: 'pair', defaultProductionValue: '10', defaultProductionUnit: 'days' },
  { name: 'Custom Satchel', description: 'Made to order', defaultUnitPrice: '2950.00', unitLabel: 'each', defaultProductionValue: '4', defaultProductionUnit: 'weeks' },
  { name: 'Workshop Labour', description: 'Repairs and fitting', defaultUnitPrice: '350.00', unitLabel: 'hour', defaultProductionValue: '1', defaultProductionUnit: 'days' },
  { name: 'Retired Keyring', description: 'No longer made', defaultUnitPrice: '60.00', unitLabel: 'each', defaultProductionValue: '2', defaultProductionUnit: 'days', active: false },
];

const day = (offset: number): string => { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10); };

/** Fills an EMPTY database with fictional data using the real services, so totals, snapshots and status rules are the real ones. */
export function seedDemoData(app: AppContainer): DemoSummary {
  const s = app.settingsService.load();
  app.settingsService.update({
    ...s, businessName: 'Demo Leatherworks (SAMPLE DATA)', contactName: 'Demo Owner', phone: '021 555 0000', email: 'demo@example.com',
    address: '1 Workshop Lane\nCape Town\n8001', salesPerson: 'Demo Owner', bankingDetails: 'Demo Bank\nAccount 000 000 000\nBranch 000000',
    defaultExpiryDays: 30, defaultPaymentTerms: 'Due on receipt',
  });

  const customers = CUSTOMERS.map(c => app.customerService.create(c));
  const materials = MATERIALS.map(m => app.materialService.create(m));
  const products = PRODUCTS.map(p => app.productService.create(p));
  // the services create everything active, so the two "retired" records are switched off explicitly
  customers.filter(c => CUSTOMERS.find(x => x.name === c.name)?.active === false).forEach(c => app.customerService.deactivate(c.id));
  products.filter(p => PRODUCTS.find(x => x.name === p.name)?.active === false).forEach(p => app.productService.deactivate(p.id));
  const byName = Object.fromEntries(products.map(p => [p.name, p]));
  app.productService.setMaterials(byName['Leather Belt'].id, [
    { materialId: materials[0].id, quantityRequired: '3' }, { materialId: materials[1].id, quantityRequired: '4' }, { materialId: materials[2].id, quantityRequired: '1' },
  ]);

  const quotes: Record<string, number> = {}; const invoices: Record<string, number> = {};
  const bump = (m: Record<string, number>, k: string) => { m[k] = (m[k] ?? 0) + 1; };

  interface Spec { customer: number; ago: number; subject: string; prod: [string, string]; lines: [string, string, string?][]; discount?: [QuoteInput['discountType'], string]; }
  const make = (spec: Spec, target: QuoteStatus, invoiceTarget?: InvoiceStatus): void => {
    const input: QuoteInput = {
      customerId: customers[spec.customer].id, quoteDate: day(-spec.ago), subject: spec.subject,
      productionValue: spec.prod[0], productionUnit: spec.prod[1], discountType: spec.discount?.[0] ?? 'NONE', discountValue: spec.discount?.[1] ?? '0',
      items: spec.lines.map(([name, qty, price]) => ({ productId: byName[name].id, name, quantity: qty, ...(price ? { unitPrice: price } : {}) })),
    };
    let q = app.quoteService.createDraft(input);
    const path: Partial<Record<QuoteStatus, QuoteStatus[]>> = {
      DRAFT: [], ISSUED: ['ISSUED'], ACCEPTED: ['ISSUED', 'ACCEPTED'], REJECTED: ['ISSUED', 'REJECTED'], EXPIRED: ['ISSUED', 'EXPIRED'],
      IN_PRODUCTION: ['ISSUED', 'ACCEPTED', 'IN_PRODUCTION'], COMPLETED: ['ISSUED', 'ACCEPTED', 'IN_PRODUCTION', 'COMPLETED'], INVOICED: ['ISSUED', 'ACCEPTED'],
    };
    for (const step of path[target] ?? []) q = step === 'ISSUED' ? app.quoteService.issue(q.id) : app.quoteService.changeStatus(q.id, step);
    if (target === 'INVOICED') {
      const inv = app.invoiceService.convertFromQuote(q.id);
      const status = invoiceTarget ?? 'DRAFT';
      if (status !== 'DRAFT') app.invoiceService.changeStatus(inv.id, 'ISSUED');
      if (status === 'PARTIALLY_PAID') app.invoiceService.recordPayment(inv.id, '500.00');
      else if (status === 'PAID') app.invoiceService.changeStatus(inv.id, 'PAID');
      else if (status === 'OVERDUE' || status === 'CANCELLED') app.invoiceService.changeStatus(inv.id, status);
      bump(invoices, status);
    }
    bump(quotes, target);
  };

  make({ customer: 0, ago: 1, subject: 'Belts for the spring range', prod: ['14', 'days'], lines: [['Leather Belt', '10']], discount: ['PERCENT', '10'] }, 'DRAFT');
  make({ customer: 3, ago: 0, subject: 'Wallet gift order', prod: ['7', 'days'], lines: [['Wallet', '4']] }, 'DRAFT');
  make({ customer: 1, ago: 3, subject: 'Boot resoles for the staff', prod: ['10', 'days'], lines: [['Boot Resole', '6']] }, 'ISSUED');
  make({ customer: 2, ago: 5, subject: 'Branded satchels', prod: ['4', 'weeks'], lines: [['Custom Satchel', '3'], ['Workshop Labour', '4']], discount: ['FIXED', '300.00'] }, 'ISSUED');
  make({ customer: 4, ago: 6, subject: 'Showroom dog collars', prod: ['5', 'days'], lines: [['Dog Collar', '12', '240.00']] }, 'ACCEPTED');
  make({ customer: 5, ago: 20, subject: 'Saddle bags for the trail season', prod: ['3', 'weeks'], lines: [['Saddle Bag', '2']] }, 'REJECTED');
  make({ customer: 6, ago: 60, subject: 'Wallet replacement', prod: ['7', 'days'], lines: [['Wallet', '1']] }, 'EXPIRED');
  make({ customer: 0, ago: 14, subject: 'Custom satchels, first batch', prod: ['4', 'weeks'], lines: [['Custom Satchel', '2']] }, 'IN_PRODUCTION');
  make({ customer: 1, ago: 30, subject: 'Workshop belts', prod: ['14', 'days'], lines: [['Leather Belt', '8']] }, 'COMPLETED');
  make({ customer: 2, ago: 25, subject: 'Belt order (draft invoice)', prod: ['14', 'days'], lines: [['Leather Belt', '5']] }, 'INVOICED', 'DRAFT');
  make({ customer: 3, ago: 24, subject: 'Resoles (issued invoice)', prod: ['10', 'days'], lines: [['Boot Resole', '2']] }, 'INVOICED', 'ISSUED');
  make({ customer: 4, ago: 23, subject: 'Satchel (part paid)', prod: ['4', 'weeks'], lines: [['Custom Satchel', '1']] }, 'INVOICED', 'PARTIALLY_PAID');
  make({ customer: 5, ago: 22, subject: 'Dog collars (paid)', prod: ['5', 'days'], lines: [['Dog Collar', '6']] }, 'INVOICED', 'PAID');
  make({ customer: 6, ago: 21, subject: 'Saddle bag (overdue)', prod: ['3', 'weeks'], lines: [['Saddle Bag', '1']] }, 'INVOICED', 'OVERDUE');
  make({ customer: 0, ago: 19, subject: 'Wallets (cancelled)', prod: ['7', 'days'], lines: [['Wallet', '3']] }, 'INVOICED', 'CANCELLED');

  return { customers: customers.length, products: products.length, materials: materials.length, quotes, invoices };
}
