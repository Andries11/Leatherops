import { createHash } from 'node:crypto';
import type { Migration } from './migrations';

/** Statements that remove or rename existing columns/tables. The database policy (#30) allows them only with an explicit owner approval marker. */
const DESTRUCTIVE = /\bDROP\s+(TABLE|COLUMN)\b|\bRENAME\s+(TO|COLUMN)\b/gi;

export function findDestructiveStatements(sql: string): string[] {
  return [...sql.matchAll(DESTRUCTIVE)].map(m => m[0].toUpperCase().replace(/\s+/g, ' '));
}

export function migrationChecksum(m: Pick<Migration, 'sql'>): string {
  return createHash('sha256').update(m.sql).digest('hex');
}
