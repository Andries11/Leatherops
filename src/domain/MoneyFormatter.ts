import { Money } from './Money';

const SYMBOLS: Record<string, string> = { ZAR: 'R', USD: '$', EUR: '€', GBP: '£' };

/** Display formatting for PDFs and UI, e.g. "R4,500.00". Stored values stay plain decimals. */
export class MoneyFormatter {
  constructor(private readonly currencyCode = 'ZAR') {}

  format(amount: string | Money): string {
    const text = Money.of(amount).toString();
    const negative = text.startsWith('-');
    const [whole, cents] = text.replace('-', '').split('.');
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const symbol = SYMBOLS[this.currencyCode] ?? `${this.currencyCode} `;
    return `${negative ? '-' : ''}${symbol}${grouped}.${cents}`;
  }
}
