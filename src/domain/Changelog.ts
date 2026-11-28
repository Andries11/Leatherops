/** `notes` is the optional plain-language "What's new for you" section of a release; `changes` are the technical, commit-style lines. */
export interface ChangelogEntry { version: string; date: string; changes: string[]; notes?: string[] }

const HEADING = /^##\s+v(\d+\.\d+\.\d+)\s+-\s+(\S+)\s*$/;
const BULLET = /^-\s+(.*\S)\s*$/;
const NOTES_MARKER = /^\*\*what'?s new for you\*\*\s*$/i;   // "**What's new for you**" starts the plain-language section
const OTHER_MARKER = /^\*\*[^*]+\*\*\s*$/;               // any other bold line (e.g. "**Technical changes**") ends it

/** Parses CHANGELOG.md ("## vX.Y.Z - date" blocks of "- change" lines) in the order written (newest first). Anything else is ignored. */
export function parseChangelog(text: string): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  let current: ChangelogEntry | null = null;
  let inNotes = false;
  for (const line of text.split(/\r?\n/)) {
    const h = HEADING.exec(line);
    if (h) { current = { version: h[1], date: h[2], changes: [] }; entries.push(current); inNotes = false; continue; }
    if (line.startsWith('#')) { current = null; inNotes = false; continue; }        // some other heading ends the block
    if (current && NOTES_MARKER.test(line)) { inNotes = true; current.notes ??= []; continue; }
    if (current && OTHER_MARKER.test(line)) { inNotes = false; continue; }
    const b = BULLET.exec(line);
    if (b && current) (inNotes ? current.notes! : current.changes).push(b[1]);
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

/** Prefixes of lines that are about how the app is built, not what it does for the user. */
const DEVELOPER_ONLY = new Set(['docs', 'chore', 'test', 'ci', 'build', 'refactor', 'dev', 'style']);
const PREFIX = /^([a-z]+)(\([^)]*\))?:\s*/i;
const NOTHING_USER_FACING = 'Improvements and fixes behind the scenes to keep things running smoothly.';

/**
 * The lines to show a user for one release. A plain-language "What's new for you" section is used as written. Otherwise the commit-style
 * lines are cleaned for display only: developer-only lines are dropped, "fix:"/"feat:" and "(#12)" are removed, and the first letter is a capital.
 */
export function friendlyChanges(entry: ChangelogEntry): string[] {
  if (entry.notes && entry.notes.length > 0) return entry.notes;
  const lines: string[] = [];
  for (const raw of entry.changes) {
    const prefix = PREFIX.exec(raw);
    if (prefix && DEVELOPER_ONLY.has(prefix[1].toLowerCase())) continue;
    const text = raw.replace(PREFIX, '').replace(/\s*\((?:#\d+(?:,\s*#\d+)*)\)\s*$/g, '').trim();
    if (text) lines.push(text.charAt(0).toUpperCase() + text.slice(1));
  }
  return lines.length > 0 ? lines : [NOTHING_USER_FACING];
}
