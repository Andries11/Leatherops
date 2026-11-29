import { h, clear } from '../../core/dom.js';
import { FormBuilder } from '../../core/FormBuilder.js';
import { Modal } from '../../core/Modal.js';
import { CUSTOMER_FIELDS } from '../CustomersView.js';
import type { Customer } from '../../types.js';

/** The "Customer" dropdown of a quote, with the "+ New" dialog that adds a customer without leaving the quote being built. */
export class CustomerField {
  /** The dropdown element to place in the page. */
  readonly element: HTMLSelectElement = h('select', { id: 'qb-customer', 'aria-label': 'Customer' });

  /**
   * @param customers the customers to offer (active ones, plus the quote's own customer even if it was deactivated)
   * @param createCustomer saves a new customer and returns it, or returns nothing if saving failed (the user was already told why)
   * @param notifySuccess shows a short confirmation to the user
   */
  constructor(private customers: Customer[], private readonly createCustomer: (input: Partial<Customer>) => Promise<Customer | undefined>, private readonly notifySuccess: (message: string) => void) {}

  /**
   * Rebuilds the list of customers and chooses one.
   * @param selected the id of the customer to show as chosen, or null for "Select a customer…"
   */
  fill(selected: number | null): void {
    clear(this.element);
    this.element.append(h('option', { value: '' }, 'Select a customer…'), ...this.customers.map(c => h('option', { value: String(c.id), selected: c.id === selected }, (c.companyName ? `${c.name} — ${c.companyName}` : c.name) + (c.active ? '' : ' (inactive)'))));
  }

  /**
   * The customer currently chosen.
   * @returns the customer's id, or null when none is chosen
   */
  get value(): number | null { return this.element.value ? Number(this.element.value) : null; }

  /**
   * Chooses a customer without rebuilding the list. An id that is not in the list leaves the dropdown on "Select a customer…".
   * @param id the id of the customer to choose, or null for none
   */
  select(id: number | null): void { this.element.value = id != null && this.customers.some(c => c.id === id) ? String(id) : ''; }

  /** Opens the "New customer" dialog. On save the customer is added to the list and chosen; the quote being built is not touched. */
  openNewDialog(): void {
    const form = new FormBuilder(CUSTOMER_FIELDS);
    Modal.open('New customer', form.element, [
      { label: 'Cancel', onClick: () => undefined },
      { label: 'Save customer', primary: true, onClick: async () => {
        const c = await this.createCustomer(form.read());
        if (!c) return false;
        this.customers = [...this.customers, c].sort((a, b) => a.name.localeCompare(b.name));
        this.fill(c.id);
        this.notifySuccess('Customer added.');
      } },
    ], true);
  }
}
