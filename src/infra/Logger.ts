import { appendFileSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';
import { redactStack, redactText, redactValue } from './LogRedactor';

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

/** Optional settings for the logger; every one has a safe default. */
export interface LoggerOptions {
  /** App version written on every line. */
  version?: string;
  /** A file is rolled over when it would grow past this many bytes (default 1,000,000). */
  maxBytes?: number;
  /** Most files kept: app.log plus older app.1.log ... (default 5, so about 5 MB at most). */
  maxFiles?: number;
}

const CRUMBS_KEPT = 30;
const FLUSH_AFTER_LINES = 50;
const FLUSH_AFTER_MS = 250;

/**
 * Structured JSON-lines logger (spec §8, ticket #97). Stack traces go to the file, never to the UI. Everything is redacted before it is
 * written (no customer or banking data), files roll over at a size cap, every line carries the session id and app version, and every
 * ERROR carries the last actions the user took ("breadcrumbs"). It must never crash or slow the app: failures are swallowed and
 * INFO lines are batched (WARN and ERROR are written at once).
 */
export class Logger {
  readonly session = randomUUID().slice(0, 8);
  private seq = 0;
  private size = 0;
  private buffer: string[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly crumbs: { t: string; event: string }[] = [];
  private maskTerms: (text: string) => string = t => t;
  private readonly maxBytes: number;
  private readonly maxFiles: number;

  /**
   * @param filePath where app.log lives, or null for a logger that writes nothing (tests)
   * @param options version stamp and size limits
   */
  constructor(private readonly filePath: string | null, private readonly options: LoggerOptions = {}) {
    this.maxBytes = options.maxBytes ?? 1_000_000;
    this.maxFiles = Math.max(1, options.maxFiles ?? 5);
    if (filePath) {
      try { mkdirSync(dirname(filePath), { recursive: true }); this.size = existsSync(filePath) ? statSync(filePath).size : 0; } catch { /* never crash */ }
    }
  }

  /**
   * Installs the mask for known customer names, applied to every piece of text before it is written (ticket #158).
   * @param mask replaces known names in a text, for example `SensitiveTerms.mask`
   */
  setTermMasker(mask: (text: string) => string): void { this.maskTerms = mask; }

  /**
   * Applies the name mask to every text inside a value (never to keys).
   * @param value a message, a context object, an array or a nested mix of them
   * @param depth how deep we are (callers leave this out)
   * @returns a copy with known names masked
   */
  private maskDeep(value: unknown, depth = 0): unknown {
    if (typeof value === 'string') return this.maskTerms(value);
    if (depth >= 6 || value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(v => this.maskDeep(v, depth + 1));
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, this.maskDeep(v, depth + 1)]));
  }

  /**
   * Writes a normal line.
   * @param message short description, no personal data
   * @param context extra facts (redacted automatically)
   */
  info(message: string, context?: object): void { this.write('INFO', message, context); }

  /**
   * Writes a warning (written at once).
   * @param message short description
   * @param context extra facts (redacted automatically)
   */
  warn(message: string, context?: object): void { this.write('WARN', message, context); }

  /**
   * Writes an error with the user's recent actions attached (written at once).
   * @param message short description
   * @param error the thrown value; its stack is kept in the file
   * @param context extra facts (redacted automatically)
   */
  error(message: string, error?: unknown, context?: object): void {
    const err = error instanceof Error ? { type: error.name, message: error.message, stack: error.stack ? redactStack(error.stack) : undefined } : error;
    this.write('ERROR', message, { ...context, error: err, breadcrumbs: this.crumbs.slice() });
  }

  /**
   * Records something the user did or the app did (a screen opened, a button used). Also remembered as a breadcrumb for later errors.
   * @param event short slug such as "nav:quotes" or "action:QuoteService.issue"; never personal text
   * @param context extra facts (redacted automatically)
   */
  event(event: string, context?: object): void {
    const t = new Date().toISOString();
    this.crumbs.push({ t, event: redactText(event, 80) });
    if (this.crumbs.length > CRUMBS_KEPT) this.crumbs.shift();
    this.write('INFO', event, { ...context, kind: 'event' });
  }

  /** @returns the folder the log files live in, or null for a logger that writes nothing */
  get folder(): string | null { return this.filePath ? dirname(this.filePath) : null; }

  /**
   * @returns the last (up to 30) events, oldest first
   */
  breadcrumbs(): { t: string; event: string }[] { return this.crumbs.slice(); }

  /**
   * @returns the log files that exist, newest first (app.log, app.1.log ...), or an empty list for a logger without a file
   */
  files(): string[] {
    if (!this.filePath) return [];
    return Array.from({ length: this.maxFiles }, (_, i) => this.fileAt(i)).filter(f => existsSync(f));
  }

  /** Writes any batched lines now. Call before reading the log and when the app quits. */
  flush(): void {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (!this.filePath || this.buffer.length === 0) { this.buffer = []; return; }
    const text = this.buffer.join('');
    this.buffer = [];
    try {
      if (this.size > 0 && this.size + text.length > this.maxBytes) this.rotate();
      appendFileSync(this.filePath, text);
      this.size += text.length;
    } catch { /* logging must never crash the app */ }
  }

  /**
   * @param i 0 for app.log, 1 for app.1.log, and so on
   * @returns the path of that log file
   */
  private fileAt(i: number): string { return i === 0 ? this.filePath! : this.filePath!.replace(/\.log$/, `.${i}.log`); }

  /**
   * Rolls the log files over (app.log becomes app.1.log, and so on); the oldest is deleted. Failures are ignored.
   */
  private rotate(): void {
    try {
      rmSync(this.fileAt(this.maxFiles - 1), { force: true });
      for (let i = this.maxFiles - 2; i >= 0; i--) if (existsSync(this.fileAt(i))) renameSync(this.fileAt(i), this.fileAt(i + 1));
      this.size = 0;
    } catch { /* a failed roll-over must not stop logging */ }
  }

  /**
   * Adds one redacted JSON line to the buffer (written at once for warnings and errors).
   * @param level INFO, WARN or ERROR
   * @param message short text, redacted before it is written
   * @param context extra facts, redacted before they are written
   */
  private write(level: LogLevel, message: string, context?: object): void {
    if (!this.filePath) return;
    try {
      // The context goes FIRST so it can never overwrite the real fields (a context key called "level" or "message" used to replace them).
      const line = JSON.stringify({ ...(redactValue(this.maskDeep(context ?? {})) as object), t: new Date().toISOString(), level, session: this.session, v: this.options.version, seq: ++this.seq, message: redactText(this.maskTerms(message)) }) + '\n';
      this.buffer.push(line);
      if (level !== 'INFO' || this.buffer.length >= FLUSH_AFTER_LINES) this.flush();
      else if (!this.timer) { this.timer = setTimeout(() => this.flush(), FLUSH_AFTER_MS); this.timer.unref?.(); }
    } catch { /* logging must never crash the app */ }
  }
}
