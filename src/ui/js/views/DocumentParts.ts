import { h, money } from '../core/dom.js';
import type { DocItem } from '../types.js';

/** Read-only item table + totals shared by the quote and invoice detail screens. */
export class DocumentParts {
  static items(items: DocItem[], currency: string): HTMLElement {
    return h('table', { class: 'table' },
      h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Item'), h('th', { class: 'num' }, 'Qty'), h('th', { class: 'num' }, 'Price'), h('th', { class: 'num' }, 'Amount'))),
      h('tbody', {}, ...items.map((it, i) => h('tr', {},
        h('td', {}, String(i + 1)), h('td', {}, h('strong', {}, it.productNameSnapshot), it.descriptionSnapshot ? h('div', { class: 'muted' }, it.descriptionSnapshot) : null),
        h('td', { class: 'num' }, `${it.quantity} ${it.unitLabelSnapshot}`), h('td', { class: 'num' }, money(it.unitPrice, currency)), h('td', { class: 'num' }, money(it.lineTotal, currency))))));
  }

  static totals(rows: [label: string, value: string, strong?: boolean][]): HTMLElement {
    return h('dl', { class: 'totals' }, ...rows.flatMap(([l, v, strong]) => [h('dt', { class: strong ? 'strong' : '' }, l), h('dd', { class: strong ? 'strong' : '' }, v)]));
  }

  static facts(rows: [string, string | Node | null][]): HTMLElement {
    return h('dl', { class: 'facts' }, ...rows.filter(([, v]) => v).flatMap(([l, v]) => [h('dt', {}, l), h('dd', {}, v as string | Node)]));
  }
}
