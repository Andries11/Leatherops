/**
 * Sends "what the user did" to the local diagnostics log (ticket #97), by NAME only: screens opened, actions used, errors shown.
 * Never carries what the user typed. Fire-and-forget: a failure here is ignored, so tracking can never break the screen.
 */
export class Tracker {
  /**
   * @param type 'nav' (a screen opened), 'action' (something was done) or 'error' (something failed)
   * @param name short label such as "quotes" or "QuoteService.issue"; never personal text
   * @param detail optional short note, for example "failed"
   */
  static send(type: 'nav' | 'action' | 'error', name: string, detail?: string): void {
    try { void Promise.resolve(window.lq.call('DiagnosticsService', 'recordEvent', { type, name: name.slice(0, 80), ...(detail ? { detail: detail.slice(0, 300) } : {}) })).catch(() => undefined); }
    catch { /* tracking must never break the screen */ }
  }

  /** Reports uncaught screen errors and unhandled promise failures. Call once at start-up. */
  static watchErrors(): void {
    window.addEventListener('error', e => Tracker.send('error', 'window.onerror', String(e.message)));
    window.addEventListener('unhandledrejection', e => Tracker.send('error', 'unhandledrejection', String((e.reason as Error)?.message ?? e.reason)));
  }
}
