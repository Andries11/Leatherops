import { View } from '../core/View.js';
import { h, clear, debounce } from '../core/dom.js';
import { FieldDef, FormBuilder } from '../core/FormBuilder.js';
import { Modal } from '../core/Modal.js';

export interface Column<T> { header: string; cell: (item: T) => string | Node; align?: 'right' }
interface Entity { id: number; active: boolean }

/**
 * Template for the list + search + create/edit/deactivate screens (customers, products, materials).
 * Subclasses supply fields, columns and the service calls; behaviour is written once here.
 */
export abstract class MasterDataView<T extends Entity> extends View {
  protected abstract readonly noun: string;
  protected abstract readonly fields: FieldDef[];
  protected abstract readonly columns: Column<T>[];
  protected abstract load(query: string, includeInactive: boolean): Promise<T[]>;
  protected abstract create(values: Record<string, unknown>): Promise<unknown>;
  protected abstract update(id: number, values: Record<string, unknown>): Promise<unknown>;
  protected abstract setActive(id: number, active: boolean): Promise<void>;
  protected blank(): Record<string, unknown> { return {}; }
  /** Optional extra content under the form when editing (e.g. customer history). */
  protected async extras(_item: T): Promise<HTMLElement | null> { return null; }
  /** Optional extra row buttons. */
  protected rowActions(_item: T, _reload: () => Promise<void>): Node[] { return []; }

  private tbody!: HTMLElement;
  private query = '';
  private showInactive = false;

  async render(root: HTMLElement): Promise<void> {
    const search = h('input', { type: 'search', placeholder: `Search ${this.noun}s…`, 'aria-label': `Search ${this.noun}s`, oninput: debounce(() => { this.query = (search as HTMLInputElement).value; void this.reload(); }, 200) });
    const inactive = h('input', { type: 'checkbox', onchange: () => { this.showInactive = (inactive as HTMLInputElement).checked; void this.reload(); } });
    this.tbody = h('tbody');
    root.append(
      h('header', { class: 'page-head' }, h('h1', {}, this.title), h('button', { class: 'btn btn-primary', onclick: () => this.openForm(null) }, `New ${this.noun}`)),
      h('div', { class: 'toolbar' }, search, h('label', { class: 'check' }, inactive, ' Show inactive')),
      h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ...this.columns.map(c => h('th', { class: c.align === 'right' ? 'num' : '' }, c.header)), h('th', {}, ''))), this.tbody),
    );
    await this.reload();
  }

  protected async reload(): Promise<void> {
    const items = await this.attempt(() => this.load(this.query, this.showInactive));
    if (!items) return;
    clear(this.tbody);
    if (items.length === 0) this.tbody.append(h('tr', {}, h('td', { colspan: this.columns.length + 1, class: 'empty' }, `No ${this.noun}s yet. Click “New ${this.noun}” to add one.`)));
    for (const item of items) {
      this.tbody.append(h('tr', { class: item.active ? '' : 'inactive' },
        ...this.columns.map(c => h('td', { class: c.align === 'right' ? 'num' : '' }, c.cell(item))),
        h('td', { class: 'row-actions' },
          ...this.rowActions(item, () => this.reload()),
          h('button', { class: 'btn btn-small', onclick: () => this.openForm(item) }, 'Edit'),
          h('button', { class: 'btn btn-small', onclick: async () => { await this.attempt(() => this.setActive(item.id, !item.active)); await this.reload(); } }, item.active ? 'Deactivate' : 'Reactivate'),
        )));
    }
  }

  protected async openForm(item: T | null): Promise<void> {
    const form = new FormBuilder(this.fields, (item as unknown as Record<string, unknown>) ?? this.blank());
    const body = h('div', {}, form.element);
    if (item) { const extra = await this.extras(item); if (extra) body.append(extra); }
    Modal.open(item ? `Edit ${this.noun}` : `New ${this.noun}`, body, [
      { label: 'Cancel', onClick: () => undefined },
      { label: 'Save', primary: true, onClick: async () => {
        const values = form.read();
        const ok = await this.attempt(async () => { await (item ? this.update(item.id, values) : this.create(values)); return true; });
        if (!ok) return false;
        this.ctx.notify.success(`${this.noun[0].toUpperCase()}${this.noun.slice(1)} saved.`);
        await this.reload();
      } },
    ], true);
  }
}
