import type { QuoteInputDto } from './Services.js';

/**
 * Keeps a quote that is still being typed in memory, so opening another screen (to look at the product list, say)
 * and coming back does not throw it away (#46). One copy per quote: "new" or "edit:<id>".
 * Memory only: it is gone when the app closes, and it is dropped as soon as the quote is saved or issued.
 */
export class UnsavedQuotes {
  private readonly copies = new Map<string, QuoteInputDto>();
  get(key: string): QuoteInputDto | undefined { return this.copies.get(key); }
  set(key: string, quote: QuoteInputDto): void { this.copies.set(key, quote); }
  drop(...keys: string[]): void { for (const k of keys) this.copies.delete(k); }
}

export const unsavedQuotes = new UnsavedQuotes();
