import { View } from '../core/View.js';
import { h, clear, debounce, money, statusBadge } from '../core/dom.js';

const STATUSES = ['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED'];

export class InvoicesView extends View {
  readonly title = 'Invoices';
  private tbody!: HTMLElement;
  private query = '';
  private status = '';

  async render(root: HTMLElement): Promise<void> {
    const search = h('input', { type: 'search', placeholder: 'Search by invoice no., quote no. or customer…', 'aria-label': 'Search invoices', oninput: debounce(() => { this.query = (search as HTMLInputElement).value; void this.reload(); }, 200) });
    const status = h('select', { 'aria-label': 'Filter by status', onchange: () => { this.status = (status as HTMLSelectElement).value; void this.reload(); } },
      h('option', { value: '' }, 'All statuses'), ...STATUSES.map(s => h('option', { value: s }, s.replace('_', ' ').toLowerCase())));
    this.tbody = h('tbody');
    root.append(
      h('header', { class: 'page-head' }, h('h1', {}, 'Invoices')),
      h('p', { class: 'muted' }, 'Invoices are created from accepted quotes. Open a quote and choose “Convert to invoice”.'),
      h('div', { class: 'toolbar' }, search, status),
      h('table', { class: 'table clickable' }, h('thead', {}, h('tr', {}, ...['Number', 'Customer', 'Date', 'Due', 'Status'].map(t => h('th', {}, t)), h('th', { class: 'num' }, 'Total'), h('th', { class: 'num' }, 'Balance'))), this.tbody));
    await this.reload();
  }

  private async reload(): Promise<void> {
    const invoices = await this.attempt(() => this.s.invoices.search(this.query, this.status));
    if (!invoices) return;
    clear(this.tbody);
    if (!invoices.length) this.tbody.append(h('tr', {}, h('td', { colspan: 7, class: 'empty' }, 'No invoices found.')));
    for (const i of invoices) {
      this.tbody.append(h('tr', { tabindex: 0, onclick: () => this.ctx.router.go(`/invoices/${i.id}`), onkeydown: (e: Event) => { if ((e as KeyboardEvent).key === 'Enter') this.ctx.router.go(`/invoices/${i.id}`); } },
        h('td', {}, h('strong', {}, i.invoiceNumber)), h('td', {}, i.customerSnapshot.name), h('td', {}, i.invoiceDate), h('td', {}, i.dueDate), h('td', {}, statusBadge(i.status)),
        h('td', { class: 'num' }, money(i.finalTotal, i.currencyCode)), h('td', { class: 'num' }, money(i.balanceDue, i.currencyCode))));
    }
  }
}
