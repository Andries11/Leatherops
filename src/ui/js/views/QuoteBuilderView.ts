import { View, AppContext } from '../core/View.js';
import { unsavedQuotes } from '../core/UnsavedQuotes.js';
import { h, clear, debounce, money, todayIso, trashIcon } from '../core/dom.js';
import { FormBuilder } from '../core/FormBuilder.js';
import { Modal } from '../core/Modal.js';
import { CUSTOMER_FIELDS } from './CustomersView.js';
import type { QuoteInputDto } from '../core/Services.js';
import type { Customer, Product, Quote, Settings } from '../types.js';

const DEFAULT_UNITS = ['each', 'pair', 'set', 'm', 'hour', 'day'];
const ADD_UNIT = '__add_unit__';

interface Row { el: HTMLElement; name: HTMLInputElement; desc: HTMLInputElement; qty: HTMLInputElement; unit: HTMLSelectElement; price: HTMLInputElement; total: HTMLElement }

/**
 * Dynamic quote form. All state lives in the DOM and this object, so adding a customer in a dialog
 * or a failed save never loses what was typed. Totals always come from QuoteService.calculate.
 */
export class QuoteBuilderView extends View {
  readonly title: string;
  private quoteId: number | null;
  private settings!: Settings;
  private products: Product[] = [];
  private customers: Customer[] = [];
  private addedUnits: string[] = [];
  private rows: Row[] = [];
  private customerSel!: HTMLSelectElement;
  private readonly f: Record<string, HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement> = {};
  private itemsHost!: HTMLElement;
  private totalsHost!: HTMLElement;
  private readonly recalc = debounce(() => void this.updateTotals(), 250);

  constructor(ctx: AppContext, quoteId: number | null = null) {
    super(ctx);
    this.quoteId = quoteId;
    this.title = quoteId ? 'Edit quote' : 'New quote';
  }

  async render(root: HTMLElement): Promise<void> {
    const [settings, products, customers, existing] = await Promise.all([
      this.s.settings.load(), this.s.products.search(''), this.s.customers.search('', true), this.quoteId ? this.s.quotes.get(this.quoteId) : Promise.resolve(null),
    ]);
    this.settings = settings; this.products = products;
    // New quotes offer active customers only. A draft also keeps ITS customer even if that customer was deactivated since (#52),
    // otherwise the select would show blank and saving would silently wipe the customer from the quote.
    this.customers = customers.filter(c => c.active || c.id === existing?.customerId);
    if (existing && existing.status !== 'DRAFT') { this.ctx.notify.error('Only draft quotes can be edited.'); this.ctx.router.go(`/quotes/${existing.id}`); return; }

    const date = todayIso();
    const q = existing;
    const field = (key: string, label: string, el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, wide = false) => {
      this.f[key] = el; el.id = `qb-${key}`;
      return h('div', { class: `field${wide ? ' field-wide' : ''}` }, h('label', { for: el.id }, label), el);
    };
    const input = (type: string, value: string, extra: Record<string, string> = {}) => h('input', { type, value, ...extra, oninput: this.recalc });
    this.customerSel = h('select', { id: 'qb-customer', 'aria-label': 'Customer' });
    this.fillCustomers(q?.customerId ?? null);
    this.itemsHost = h('div', { class: 'items' });
    this.totalsHost = h('div', { class: 'totals-host' });

    root.append(
      h('header', { class: 'page-head' }, h('h1', {}, this.title), q ? h('span', { class: 'muted' }, q.quoteNumber) : null),
      h('section', { class: 'panel' }, h('div', { class: 'form-grid' },
        h('div', { class: 'field' }, h('label', { for: 'qb-customer' }, 'Customer *'), h('div', { class: 'inline' }, this.customerSel, h('button', { class: 'btn btn-small', type: 'button', onclick: () => this.newCustomer() }, '+ New'))),
        field('subject', 'Subject', input('text', q?.subject ?? '', { placeholder: 'e.g. Saddle bags for the spring range' })),
        field('quoteDate', 'Quote date', input('date', q?.quoteDate ?? date)),
        field('expiryDate', 'Valid until (optional)', input('date', q ? (q.expiryDate ?? '') : this.defaultExpiry(date))),
        field('productionValue', 'Expected production time *', input('text', q?.productionValue ?? '', { placeholder: 'e.g. 3' })),
        field('productionUnit', 'Production unit *', input('text', q?.productionUnit ?? '', { placeholder: 'days / weeks' })))),
      h('section', { class: 'panel' }, h('h2', {}, 'Items'),
        h('datalist', { id: 'product-list' }, ...this.products.map(p => h('option', { value: p.name }))),
        h('div', { class: 'item-head' }, h('span', {}, 'Item'), h('span', {}, 'Description'), h('span', {}, 'Qty'), h('span', {}, 'Unit'), h('span', {}, 'Price per unit'), h('span', { class: 'num' }, 'Amount'), h('span', {})),
        this.itemsHost, h('button', { class: 'btn btn-small', type: 'button', onclick: () => this.addRow() }, '+ Add item')),
      h('section', { class: 'panel' }, h('div', { class: 'form-grid' },
        field('discountType', 'Discount', this.select([['NONE', 'No discount'], ['FIXED', 'Fixed amount'], ['PERCENT', 'Percentage']], q?.discountType ?? 'NONE')),
        field('discountValue', 'Discount value', input('number', q && q.discountType !== 'NONE' ? q.discountValue : '0', { step: '0.01', min: '0' })),
        field('notes', 'Notes', h('textarea', { rows: 3, oninput: this.recalc }, q ? q.notes : settings.defaultNotes), true),
        field('terms', 'Terms & conditions', h('textarea', { rows: 4, oninput: this.recalc }, q ? q.terms : settings.defaultTerms), true)),
        this.totalsHost),
      h('div', { class: 'actions sticky' },
        h('button', { class: 'btn', onclick: () => void this.save() }, 'Save draft'),
        h('button', { class: 'btn', onclick: () => void this.pdf('preview') }, 'Preview PDF'),
        h('button', { class: 'btn', onclick: () => void this.pdf('save') }, 'Download PDF'),
        h('button', { class: 'btn btn-primary', onclick: () => void this.issue() }, 'Issue quote')),
    );
    this.f.discountType.addEventListener('change', this.recalc);
    if (q && q.items.length) for (const it of q.items) this.addRow(it);
    else this.addRow();
    const kept = unsavedQuotes.get(this.key);
    if (kept) { this.restore(kept); this.ctx.notify.success('Your unsaved quote was restored.'); }
    // Remember every edit, so leaving this screen does not lose the quote (#46).
    root.addEventListener('input', () => this.remember());
    root.addEventListener('change', () => this.remember());
    void this.updateTotals();
  }

  // ---- keeping an unsaved quote while the user visits other screens (#46) ----

  private get key(): string { return this.quoteId ? `edit:${this.quoteId}` : 'new'; }
  private remember(): void { unsavedQuotes.set(this.key, this.collect()); }

  private restore(d: QuoteInputDto): void {
    const set = (k: string, v: string) => { this.f[k].value = v; };
    set('subject', d.subject ?? ''); set('quoteDate', d.quoteDate); set('expiryDate', d.expiryDate ?? '');
    set('productionValue', d.productionValue ?? ''); set('productionUnit', d.productionUnit ?? '');
    set('discountType', d.discountType); set('discountValue', d.discountValue ?? '0'); set('notes', d.notes ?? ''); set('terms', d.terms ?? '');
    this.customerSel.value = d.customerId != null && this.customers.some(c => c.id === d.customerId) ? String(d.customerId) : '';
    this.itemsHost.replaceChildren(); this.rows = [];
    for (const it of d.items.length ? d.items : [null]) {
      this.addRow(it ? { productId: it.productId, productNameSnapshot: it.name, descriptionSnapshot: it.description, unitLabelSnapshot: it.unitLabel, quantity: it.quantity, unitPrice: it.unitPrice } as never : undefined);
    }
  }

  // ---- UI pieces ----

  private select(options: [string, string][], value: string): HTMLSelectElement {
    return h('select', {}, ...options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
  }

  private fillCustomers(selected: number | null): void {
    clear(this.customerSel);
    this.customerSel.append(h('option', { value: '' }, 'Select a customer…'), ...this.customers.map(c => h('option', { value: String(c.id), selected: c.id === selected }, (c.companyName ? `${c.name} — ${c.companyName}` : c.name) + (c.active ? '' : ' (inactive)'))));
  }

  private defaultExpiry(from: string): string {
    if (!this.settings.defaultExpiryDays) return '';
    const d = new Date(from + 'T00:00:00'); d.setDate(d.getDate() + this.settings.defaultExpiryDays);
    return todayIsoOf(d);
  }

  private newCustomer(): void {
    const form = new FormBuilder(CUSTOMER_FIELDS);
    Modal.open('New customer', form.element, [
      { label: 'Cancel', onClick: () => undefined },
      { label: 'Save customer', primary: true, onClick: async () => {
        const c = await this.attempt(() => this.s.customers.create(form.read()));
        if (!c) return false;
        this.customers = [...this.customers, c].sort((a, b) => a.name.localeCompare(b.name));
        this.fillCustomers(c.id); // the quote being built is untouched
        this.ctx.notify.success('Customer added.');
      } },
    ], true);
  }

  private addRow(item?: Quote['items'][number]): void {
    const cell = (el: HTMLElement) => el;
    const name = h('input', { type: 'text', list: 'product-list', placeholder: 'Type to search products…', 'aria-label': 'Item', value: item?.productNameSnapshot ?? '', oninput: () => this.onNameChange(row) });
    const desc = h('input', { type: 'text', 'aria-label': 'Description', value: item?.descriptionSnapshot ?? '', oninput: this.recalc });
    const qty = h('input', { type: 'number', step: 'any', min: '0', 'aria-label': 'Quantity', value: item?.quantity ?? '1', oninput: this.recalc });
    const unit = this.unitSelect(item?.unitLabelSnapshot ?? 'each');
    const price = h('input', { type: 'number', step: '0.01', min: '0', 'aria-label': 'Unit price', value: item?.unitPrice ?? '', oninput: this.recalc });
    const total = h('span', { class: 'num line-total' }, '');
    // A white button with a red dustbin. It is hidden (see syncRemoveButtons) while there is only one item, because the last item cannot be removed.
    const remove = h('button', { class: 'btn btn-small btn-remove', type: 'button', 'aria-label': 'Remove item', title: 'Remove this item', onclick: () => { if (this.rows.length > 1) { row.el.remove(); this.rows = this.rows.filter(r => r !== row); this.syncRemoveButtons(); this.remember(); void this.updateTotals(); } } }, trashIcon());
    const row: Row = { el: h('div', { class: 'item-row' }, cell(name), cell(desc), cell(qty), cell(unit), cell(price), total, remove), name, desc, qty, unit, price, total };
    this.rows.push(row);
    this.itemsHost.append(row.el);
    this.syncRemoveButtons();
  }

  // ---- units: a dropdown of known units, with "Add unit…" always last ----

  /** The units on offer: the usual ones, every unit used by a product, and every unit used on this quote or one added here. */
  private knownUnits(): string[] {
    const all = [...DEFAULT_UNITS, ...this.products.map(p => p.unitLabel), ...this.addedUnits].map(u => u.trim()).filter(Boolean);
    return [...new Set(all)];
  }

  private unitSelect(selected: string): HTMLSelectElement {
    const sel = h('select', { 'aria-label': 'Unit', onchange: () => this.onUnitChange(sel) });
    this.fillUnits(sel, selected);
    return sel;
  }

  private fillUnits(sel: HTMLSelectElement, selected: string): void {
    const units = this.knownUnits();
    if (selected && !units.includes(selected)) units.push(selected); // a stored unit that is no longer on any list is still shown
    clear(sel);
    sel.append(...units.map(u => h('option', { value: u, selected: u === selected }, u)), h('option', { value: ADD_UNIT }, 'Add unit…'));
    sel.dataset.last = selected;
  }

  private setUnit(sel: HTMLSelectElement, unit: string): void {
    if (unit && ![...sel.options].some(o => o.value === unit)) { this.addedUnits.push(unit); this.fillUnits(sel, unit); }
    sel.value = unit || 'each';
    sel.dataset.last = sel.value;
  }

  private onUnitChange(sel: HTMLSelectElement): void {
    if (sel.value !== ADD_UNIT) { sel.dataset.last = sel.value; this.recalc(); return; }
    const previous = sel.dataset.last ?? 'each';
    const name = h('input', { type: 'text', name: 'unit', placeholder: 'e.g. bolt, m, hour', maxlength: '20', 'aria-label': 'New unit' });
    Modal.open('Add unit', h('div', { class: 'field' }, h('label', {}, 'Unit name'), name), [
      { label: 'Cancel', onClick: () => { sel.value = previous; } },
      { label: 'Add unit', primary: true, onClick: async () => {
        const u = name.value.trim();
        if (!u) { this.ctx.notify.error('Enter a unit name.'); return false; }
        this.addedUnits.push(u);
        for (const r of this.rows) this.fillUnits(r.unit, r.unit === sel ? u : r.unit.dataset.last ?? 'each'); // every line offers it
        this.recalc();
      } },
    ]);
  }

  /** With one item there is nothing to remove, so the dustbin is hidden (kept in the layout so the columns do not shift). */
  private syncRemoveButtons(): void { this.itemsHost.classList.toggle('single', this.rows.length <= 1); }

  /** Picking a saved product fills its CURRENT defaults; the user may then override any field for this quote only. */
  private onNameChange(row: Row): void {
    const p = this.products.find(x => x.name.toLowerCase() === row.name.value.trim().toLowerCase());
    if (p) {
      row.desc.value = p.description; this.setUnit(row.unit, p.unitLabel); row.price.value = p.defaultUnitPrice;
      if (!this.f.productionValue.value && p.defaultProductionValue) { this.f.productionValue.value = p.defaultProductionValue; this.f.productionUnit.value = p.defaultProductionUnit; }
    }
    this.recalc();
  }

  // ---- data ----

  private collect(): QuoteInputDto {
    const v = (k: string) => this.f[k].value;
    return {
      customerId: this.customerSel.value ? Number(this.customerSel.value) : null, quoteDate: v('quoteDate'), expiryDate: v('expiryDate') || null, subject: v('subject'),
      productionValue: v('productionValue'), productionUnit: v('productionUnit'), discountType: v('discountType'), discountValue: v('discountValue') || '0', notes: v('notes'), terms: v('terms'),
      items: this.rows.map(r => ({
        productId: this.products.find(p => p.name.toLowerCase() === r.name.value.trim().toLowerCase())?.id ?? null,
        name: r.name.value, description: r.desc.value, unitLabel: r.unit.value, quantity: r.qty.value, unitPrice: r.price.value,
      })),
    };
  }

  private async updateTotals(): Promise<void> {
    const dto = this.collect();
    clear(this.totalsHost);
    try {
      const t = await this.s.quotes.calculate({ items: dto.items.filter(i => i.name.trim() && i.unitPrice !== ''), discountType: dto.discountType, discountValue: dto.discountValue });
      const cur = this.settings.currencyCode;
      let n = 0;
      this.rows.forEach(r => { r.total.textContent = (r.name.value.trim() && r.price.value !== '') ? money(t.lineTotals[n++], cur) : ''; });
      this.totalsHost.append(h('dl', { class: 'totals' },
        h('dt', {}, 'Sub total'), h('dd', {}, money(t.subtotal, cur)),
        ...(Number(t.discountAmount) > 0 ? [h('dt', {}, 'Discount'), h('dd', {}, `(-) ${money(t.discountAmount, cur)}`)] : []),
        h('dt', { class: 'strong' }, 'Total'), h('dd', { class: 'strong' }, money(t.finalTotal, cur))));
    } catch (e) {
      this.totalsHost.append(h('p', { class: 'hint-error' }, e instanceof Error ? e.message : 'Check the values entered.'));
    }
  }

  private async save(): Promise<Quote | undefined> {
    const dto = this.collect();
    const saved = await this.attempt(() => this.quoteId ? this.s.quotes.update(this.quoteId, dto) : this.s.quotes.create(dto));
    if (saved) {
      if (!this.quoteId) history.replaceState(null, '', `#/quotes/${saved.id}/edit`); // stay on this screen, now bound to the saved draft
      unsavedQuotes.drop('new', `edit:${saved.id}`); // the saved draft is now the truth (#46)
      this.quoteId = saved.id;
      this.ctx.notify.success(`Draft ${saved.quoteNumber} saved.`);
    }
    return saved;
  }

  private async pdf(action: 'preview' | 'save'): Promise<void> {
    const saved = await this.save();
    if (!saved) return;
    const out = await this.attempt(() => this.s.api.pdf('quote', saved.id, action));
    if (out && action === 'save') this.ctx.notify.success(`PDF saved to ${out}`);
  }

  private async issue(): Promise<void> {
    const saved = await this.save();
    if (!saved) return;
    // Same rule the service enforces (#51), checked first so the user sees what is missing before any confirm window.
    const missing = [
      this.customerSel.value ? null : 'Customer',
      this.f.productionValue.value.trim() ? null : 'Expected production time', this.f.productionUnit.value.trim() ? null : 'Production unit',
    ].filter(Boolean);
    if (missing.length) { this.ctx.notify.error(`Fill in before issuing the quote: ${missing.join(', ')}.`); return; }
    if (!await Modal.confirm('Issue this quote?', 'Once issued, the prices and customer details are locked and the quote can no longer be edited.', 'Issue quote')) return;
    const q = await this.attempt(() => this.s.quotes.issue(saved.id));
    if (q) { unsavedQuotes.drop('new', `edit:${q.id}`); this.ctx.notify.success(`${q.quoteNumber} issued.`); this.ctx.router.go(`/quotes/${q.id}`); }
  }
}

function todayIsoOf(d: Date): string { const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
