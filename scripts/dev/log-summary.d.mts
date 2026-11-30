/** Parsed JSON log lines of a diagnostics bundle or app.log. */
export function parseLines(text: string): Record<string, any>[];
/** Short plain-text report of a diagnostics bundle or app.log. */
export function summarize(text: string): string;
