/** The mask that replaces a known name wherever it is found in log text. */
export const NAME_MASK = '[name]';
const MIN_TERM = 3;
const MIN_WORD = 4;
const MAX_TERMS = 2000;

/**
 * Masks the customer names (and company names, e-mails, phone numbers) that the app knows, wherever they appear in text that is about to be logged.
 * Patterns cannot recognise a name typed into free text; the customer list can (ticket #158). Matching ignores letter case and whole words only, so identifiers
 * such as "UpdateService" are never damaged by a customer called "Update". The list is re-read at most every 30 seconds, so a new customer is covered shortly after
 * it is created. A provider that fails never breaks logging: the text is returned unchanged.
 */
export class SensitiveTerms {
  private pattern: RegExp | null = null;
  private loadedAt = Number.NEGATIVE_INFINITY;

  /**
   * @param provider gives the current terms (for example every customer's name, company, e-mail and phone)
   * @param now the clock in milliseconds (replaceable in tests)
   * @param ttlMs how long a loaded list is used before it is read again
   */
  constructor(private readonly provider: () => string[], private readonly now: () => number = Date.now, private readonly ttlMs: number = 30_000) {}

  /**
   * Replaces every known term in the text by "[name]".
   * @param text any text that is about to be written to the log
   * @returns the text with known names masked
   */
  readonly mask = (text: string): string => {
    this.refresh();
    return this.pattern ? text.replace(this.pattern, NAME_MASK) : text;
  };

  /** Reads the list again when it is older than the time-to-live. Any failure keeps the previous list. */
  private refresh(): void {
    const t = this.now();
    if (t - this.loadedAt < this.ttlMs) return;
    this.loadedAt = t;
    try { this.pattern = SensitiveTerms.build(this.provider()); } catch { /* keep the previous list: logging must never break */ }
  }

  /**
   * Builds one case-insensitive whole-word pattern from the terms, longest first. A term with two or more words also contributes each of its words of 4 or more letters.
   * @param terms the raw terms
   * @returns the pattern, or null when there is nothing to mask
   */
  private static build(terms: string[]): RegExp | null {
    const all = new Set<string>();
    for (const raw of terms) {
      const term = String(raw ?? '').trim().replace(/\s+/g, ' ');
      if (term.length < MIN_TERM) continue;
      all.add(term);
      const words = term.split(' ');
      if (words.length >= 2) for (const w of words) { const letters = w.replace(/[^\p{L}]/gu, ''); if (letters.length >= MIN_WORD && letters === w) all.add(w); }
    }
    const parts = [...all].slice(0, MAX_TERMS).sort((a, b) => b.length - a.length).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'));
    return parts.length ? new RegExp(`(?<![\\p{L}\\p{N}_])(?:${parts.join('|')})(?![\\p{L}\\p{N}_])`, 'giu') : null;
  }
}
