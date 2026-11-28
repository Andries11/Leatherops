type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | number | boolean | ((e: Event) => void) | undefined>;

/** Tiny element builder. Text goes in via textContent, so user data can never inject markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, '').toLowerCase(), v);
    else if (k === 'class') el.className = String(v);
    else if (k === 'value') (el as unknown as HTMLInputElement).value = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

export const clear = (el: HTMLElement): void => el.replaceChildren();

const SYMBOLS: Record<string, string> = { ZAR: 'R', USD: '$', EUR: '€', GBP: '£' };
export function money(amount: string | undefined, currency = 'ZAR'): string {
  const n = Number(amount ?? 0);
  const [whole, cents] = Math.abs(n).toFixed(2).split('.');
  return `${n < 0 ? '-' : ''}${SYMBOLS[currency] ?? currency + ' '}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${cents}`;
}
export const statusLabel = (s: string): string => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase());
export const statusBadge = (s: string): HTMLElement => h('span', { class: `badge badge-${s.toLowerCase()}` }, statusLabel(s));
export const todayIso = (): string => { const d = new Date(); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
export const debounce = <A extends unknown[]>(fn: (...a: A) => void, ms: number) => { let t: number | undefined; return (...a: A) => { clearTimeout(t); t = window.setTimeout(() => fn(...a), ms); }; };
