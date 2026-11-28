import { h, clear } from '../../core/dom.js';
import { Modal } from '../../core/Modal.js';

/** The units every line offers before any product or user adds more. */
const DEFAULT_UNITS = ['each', 'pair', 'set', 'm', 'hour', 'day'];
/** The value of the last dropdown entry, "Add unit…": choosing it opens the dialog instead of picking a unit. */
const ADD_UNIT = '__add_unit__';

/**
 * Every unit dropdown on the quote lines. It knows which units to offer (the usual ones, the units used by products and any the user added),
 * keeps "Add unit…" as the last entry, and when a unit is added makes sure every line offers it.
 */
export class UnitDropdowns {
  private addedUnits: string[] = [];
  private selects: HTMLSelectElement[] = [];

  /**
   * @param productUnits returns the unit labels used by the products; read every time, so it is always current
   * @param onChanged called after a unit choice changes, so the totals can be recalculated
   * @param showError shows a short error message to the user
   */
  constructor(private readonly productUnits: () => string[], private readonly onChanged: () => void, private readonly showError: (message: string) => void) {}

  /**
   * Creates one unit dropdown for a quote line.
   * @param selected the unit to show as chosen (a stored unit that is on no list is still shown)
   * @returns the dropdown element, ready to be put on the line
   */
  create(selected: string): HTMLSelectElement {
    const sel = h('select', { 'aria-label': 'Unit', onchange: () => this.handleChange(sel) });
    this.selects.push(sel);
    this.fill(sel, selected);
    return sel;
  }

  /**
   * Chooses a unit on an existing dropdown, adding the unit to the list first if it is new.
   * @param sel the dropdown to change
   * @param unit the unit to choose; an empty text means "each"
   */
  set(sel: HTMLSelectElement, unit: string): void {
    if (unit && ![...sel.options].some(o => o.value === unit)) { this.addedUnits.push(unit); this.fill(sel, unit); }
    sel.value = unit || 'each';
    sel.dataset.last = sel.value;
  }

  /**
   * Works out the units on offer: the usual ones, every unit used by a product, and every unit added on this quote.
   * @returns the units without blanks or repeats, in the order they are shown
   */
  private known(): string[] {
    const all = [...DEFAULT_UNITS, ...this.productUnits(), ...this.addedUnits].map(u => u.trim()).filter(Boolean);
    return [...new Set(all)];
  }

  /**
   * Rebuilds the entries of one dropdown, with "Add unit…" always last.
   * @param sel the dropdown to rebuild
   * @param selected the unit to show as chosen
   */
  private fill(sel: HTMLSelectElement, selected: string): void {
    const units = this.known();
    if (selected && !units.includes(selected)) units.push(selected); // a stored unit that is no longer on any list is still shown
    clear(sel);
    sel.append(...units.map(u => h('option', { value: u, selected: u === selected }, u)), h('option', { value: ADD_UNIT }, 'Add unit…'));
    sel.dataset.last = selected;
  }

  /**
   * Reacts to the user choosing something in a dropdown: a normal unit is remembered; "Add unit…" opens a small dialog.
   * Cancelling the dialog puts the previous unit back; saving offers the new unit on every line and chooses it on this one.
   * @param sel the dropdown that changed
   */
  private handleChange(sel: HTMLSelectElement): void {
    if (sel.value !== ADD_UNIT) { sel.dataset.last = sel.value; this.onChanged(); return; }
    const previous = sel.dataset.last ?? 'each';
    const name = h('input', { type: 'text', name: 'unit', placeholder: 'e.g. bolt, m, hour', maxlength: '20', 'aria-label': 'New unit' });
    Modal.open('Add unit', h('div', { class: 'field' }, h('label', {}, 'Unit name'), name), [
      { label: 'Cancel', onClick: () => { sel.value = previous; } },
      { label: 'Add unit', primary: true, onClick: async () => {
        const u = name.value.trim();
        if (!u) { this.showError('Enter a unit name.'); return false; }
        this.addedUnits.push(u);
        this.selects = this.selects.filter(s => s.isConnected);   // forget dropdowns of lines that were removed
        for (const s of this.selects) this.fill(s, s === sel ? u : s.dataset.last ?? 'each'); // every line offers it
        this.onChanged();
      } },
    ]);
  }
}
