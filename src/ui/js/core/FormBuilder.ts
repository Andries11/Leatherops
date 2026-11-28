import { h } from './dom.js';

export interface FieldDef {
  key: string; label: string; type?: 'text' | 'email' | 'number' | 'textarea' | 'date'; required?: boolean; placeholder?: string; wide?: boolean; step?: string;
}

/** Renders labelled inputs from definitions and reads the values back. Used by every master-data form. */
export class FormBuilder {
  private readonly inputs = new Map<string, HTMLInputElement | HTMLTextAreaElement>();
  readonly element: HTMLElement;

  constructor(private readonly fields: FieldDef[], values: Record<string, unknown> = {}) {
    this.element = h('form', { class: 'form-grid', onsubmit: (e: Event) => e.preventDefault() });
    for (const f of this.fields) {
      const id = `f-${f.key}-${Math.random().toString(36).slice(2, 7)}`;
      const common = { id, name: f.key, placeholder: f.placeholder, required: f.required, value: String(values[f.key] ?? '') };
      const input = f.type === 'textarea'
        ? h('textarea', { ...common, rows: 3 }, String(values[f.key] ?? ''))
        : h('input', { ...common, type: f.type ?? 'text', step: f.step });
      this.inputs.set(f.key, input);
      this.element.append(h('div', { class: `field${f.wide ? ' field-wide' : ''}` }, h('label', { for: id }, f.label + (f.required ? ' *' : '')), input));
    }
  }

  read<T extends Record<string, unknown>>(): T {
    const out: Record<string, unknown> = {};
    for (const [k, el] of this.inputs) out[k] = el.value;
    return out as T;
  }

  focus(): void { this.inputs.values().next().value?.focus(); }
}
