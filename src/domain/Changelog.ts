export interface ChangelogEntry { version: string; date: string; changes: string[] }

const HEADING = /^##\s+v(\d+\.\d+\.\d+)\s+-\s+(\S+)\s*$/;
const BULLET = /^-\s+(.*\S)\s*$/;

/** Parses CHANGELOG.md ("## vX.Y.Z - date" blocks of "- change" lines) in the order written (newest first). Anything else is ignored. */
export function parseChangelog(text: string): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  let current: ChangelogEntry | null = null;
  for (const line of text.split(/\r?\n/)) {
    const h = HEADING.exec(line);
    if (h) { current = { version: h[1], date: h[2], changes: [] }; entries.push(current); continue; }
    if (line.startsWith('#')) { current = null; continue; }        // some other heading ends the block
    const b = BULLET.exec(line);
    if (b && current) current.changes.push(b[1]);
  }
  return entries;
}

/** Numeric comparison of major.minor.patch: negative if a < b, 0 if equal, positive if a > b. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (pa[i] ?? 0) - (pb[i] ?? 0); if (d !== 0) return d; }
  return 0;
}

/** Entries for versions newer than `from` (all of them if null) up to and including `to`, keeping the file's order. */
export function entriesBetween(entries: ChangelogEntry[], from: string | null, to: string): ChangelogEntry[] {
  return entries.filter(e => (from === null || compareVersions(e.version, from) > 0) && compareVersions(e.version, to) <= 0);
}
