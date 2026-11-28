import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export type Level = 'info' | 'warn' | 'error';
export interface LogEvent { t: string; level: Level; scenario: string | null; step: string | null; msg: string; data?: unknown }

/**
 * Structured run log. Every event is one JSON line (run.jsonl) so a person or a program can read it, and is also echoed as one readable
 * line to the console. Pass `null` as the file for no file output (tests).
 */
export class SmokeLog {
  readonly events: LogEvent[] = [];
  private readonly file: string | null;
  private readonly echo: (line: string) => void;

  constructor(file: string | null, echo: (line: string) => void = line => console.log(line)) {
    this.file = file;
    this.echo = echo;
    if (file) mkdirSync(dirname(file), { recursive: true });
  }

  event(level: Level, scenario: string | null, step: string | null, msg: string, data?: unknown): void {
    const e: LogEvent = { t: new Date().toISOString(), level, scenario, step, msg, ...(data === undefined ? {} : { data }) };
    this.events.push(e);
    if (this.file) appendFileSync(this.file, JSON.stringify(e) + '\n');
    const where = `${scenario ?? '-'}${step ? '/' + step : ''}`;
    this.echo(`${e.t.slice(11, 19)} ${level.toUpperCase().padEnd(5)} [${where}] ${msg}`);
  }
}
