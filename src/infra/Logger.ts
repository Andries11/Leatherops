import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

/** Structured JSON-lines logger. Stack traces go to the file, never to the UI (spec §8). */
export class Logger {
  constructor(private readonly filePath: string | null) {
    if (filePath) mkdirSync(dirname(filePath), { recursive: true });
  }
  info(message: string, context?: object): void { this.write('INFO', message, context); }
  warn(message: string, context?: object): void { this.write('WARN', message, context); }
  error(message: string, error?: unknown, context?: object): void {
    const err = error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : error;
    this.write('ERROR', message, { ...context, error: err });
  }
  private write(level: LogLevel, message: string, context?: object): void {
    if (!this.filePath) return;
    try { appendFileSync(this.filePath, JSON.stringify({ t: new Date().toISOString(), level, message, ...context }) + '\n'); }
    catch { /* logging must never crash the app */ }
  }
}
