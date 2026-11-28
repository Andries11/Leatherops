/**
 * Verifies GitHub Actions pins (issue #9, PR #11 review). Pure functions: the network lookup is injected,
 * so the logic is unit-tested without GitHub. The CLI is scripts/verify-action-pins.ts.
 */
export interface Pin {
  file: string; line: number;
  /** owner/repo, e.g. actions/checkout (a sub-path such as owner/repo/dir is reduced to owner/repo) */
  repo: string;
  /** whatever follows the @: should be a full lowercase commit SHA */
  ref: string;
  /** the first word of the trailing comment if it is an exact version like v7.0.1, else null */
  version: string | null;
  comment: string;
}

/** Returns the COMMIT the tag points at (annotated tags already peeled), or null if the tag does not exist. */
export type TagResolver = (repo: string, tag: string) => string | null;

const USES = /^\s*(?:-\s*)?uses:\s*([^\s#]+)\s*(?:#\s*(.*))?$/;
const EXACT_VERSION = /^v\d+\.\d+\.\d+$/;
const FULL_SHA = /^[0-9a-f]{40}$/;

/** Finds every third-party `uses:` line. Local reusable workflows (./...) are code in this repo and are skipped. */
export function parsePins(text: string, file: string): Pin[] {
  const pins: Pin[] = [];
  text.split(/\r?\n/).forEach((lineText, i) => {
    const m = USES.exec(lineText);
    if (!m || m[1].startsWith('./')) return;
    const [path, ref = ''] = m[1].split('@');
    const comment = (m[2] ?? '').trim();
    const first = comment.split(/\s+/)[0] ?? '';
    pins.push({ file, line: i + 1, repo: path.split('/').slice(0, 2).join('/'), ref, version: EXACT_VERSION.test(first) ? first : null, comment });
  });
  return pins;
}

/** One human-readable error per problem; empty array = all pins are valid. */
export function verifyPins(pins: Pin[], resolve: TagResolver): string[] {
  const errors: string[] = [];
  for (const p of pins) {
    const at = `${p.file}:${p.line}: ${p.repo}@${p.ref.slice(0, 12)}${p.ref.length > 12 ? '…' : ''}`;
    if (!FULL_SHA.test(p.ref)) { errors.push(`${at} must be pinned to a full lowercase 40-character commit SHA, not a tag, branch or short SHA`); continue; }
    if (!p.version) { errors.push(`${at} needs an exact version comment like "# v1.2.3" (found: ${p.comment ? `"# ${p.comment}"` : 'no comment'})`); continue; }
    const commit = resolve(p.repo, p.version);
    if (commit === null) { errors.push(`${at}: tag ${p.version} not found in ${p.repo}`); continue; }
    if (commit !== p.ref) {
      errors.push(`${at}: the comment says ${p.version}, which points at commit ${commit}, but ${p.ref} is pinned. ` +
        `If ${p.ref} is an annotated tag object rather than the commit, pin the commit instead; otherwise update the comment to match the pin.`);
    }
  }
  return errors;
}
