import { BaseRepository } from './BaseRepository';

/** Atomic document counters (spec §7). SQLite serialises writers, so UPDATE-then-SELECT cannot hand out a duplicate. */
export class SequenceRepository extends BaseRepository {
  next(name: 'quote' | 'invoice'): number {
    this.db.prepare('UPDATE sequence SET value = value + 1 WHERE name = ?').run(name);
    return (this.db.prepare('SELECT value FROM sequence WHERE name = ?').get(name) as { value: number }).value;
  }
}
