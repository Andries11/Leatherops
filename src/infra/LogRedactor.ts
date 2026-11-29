/** Keys whose values are never written to a log (customer and banking data, free text, secrets). Matched anywhere in the key name. */
const SENSITIVE_KEY = /name|email|phone|address|bank|account|iban|note|subject|password|token|secret|terms|description/i;
const MAX_STRING = 300;
const MAX_DEPTH = 4;

/**
 * Removes anything personal from text before it can reach a log file (ticket #97, privacy rule: customer and banking data never in logs).
 * @param text any text, for example an error message
 * @param limit the longest result allowed; longer text is cut and marked
 * @returns the text with e-mail addresses, long digit runs (phone / account numbers) and the Windows or Unix home folder masked
 */
export function redactText(text: string, limit: number = MAX_STRING): string {
  const masked = text
    .replace(/[A-Za-z]:\\Users\\[^\\/\s"']+/gi, '~')
    .replace(/\/(?:home|Users)\/[^/\s"']+/g, '~')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
    .replace(/\d[\d\s-]{5,}\d/g, '[number]');
  return masked.length > limit ? `${masked.slice(0, limit)}…[cut]` : masked;
}

/**
 * Makes a value safe to log: masks values under sensitive keys, masks personal text, limits length and nesting.
 * @param value anything JSON-like (object, array, string, number, boolean, null)
 * @param depth how deep we are already (callers leave this out)
 * @returns a copy that holds no personal data and is small enough to write
 */
export function redactValue(value: unknown, depth: number = 0): unknown {
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return redactText(value);
  if (depth >= MAX_DEPTH) return '[too deep]';
  if (Array.isArray(value)) return value.slice(0, 30).map(v => redactValue(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = SENSITIVE_KEY.test(k) ? '[hidden]' : redactValue(v, depth + 1);
    return out;
  }
  return String(typeof value);
}
