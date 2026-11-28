import { h, clear, money } from '../../core/dom.js';
import type { Totals } from '../../types.js';

/** The box under the quote that shows the sub total, the discount and the final total, or a message when they cannot be worked out. */
export class TotalsPanel {
  /** The element to place in the page. */
  readonly host: HTMLElement = h('div', { class: 'totals-host' });

  /** Empties the box (done before the new figures are asked for, so old figures never stay on screen). */
  clear(): void { clear(this.host); }

  /**
   * Shows the figures the service worked out.
   * @param t the sub total, discount amount and final total, as decimal texts
   * @param currency the currency code used to format the amounts, for example "ZAR"
   */
  show(t: Totals, currency: string): void {
    this.host.append(h('dl', { class: 'totals' },
      h('dt', {}, 'Sub total'), h('dd', {}, money(t.subtotal, currency)),
      ...(Number(t.discountAmount) > 0 ? [h('dt', {}, 'Discount'), h('dd', {}, `(-) ${money(t.discountAmount, currency)}`)] : []),
      h('dt', { class: 'strong' }, 'Total'), h('dd', { class: 'strong' }, money(t.finalTotal, currency))));
  }

  /**
   * Shows a red hint instead of figures, for example when a quantity is zero.
   * @param message the text to show
   */
  showError(message: string): void { this.host.append(h('p', { class: 'hint-error' }, message)); }
}
