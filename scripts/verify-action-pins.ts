// Checks every GitHub Actions pin in .github/workflows against the real action repositories.
// Usage: node scripts/verify-action-pins.ts      (Node 26 runs TypeScript directly; no build step)
// Fails if a pin is not a full commit SHA, or if its "# vX.Y.Z" comment is not the tag that points at that commit.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parsePins, verifyPins } from './lib/actionPins.ts';
import type { TagResolver } from './lib/actionPins.ts'; // type-only: erased at runtime, so it must not be a value import

const cache = new Map<string, string | null>();
const resolve: TagResolver = (repo, tag) => {
  const key = `${repo}@${tag}`;
  if (!cache.has(key)) {
    const out = execFileSync('git', ['ls-remote', '--tags', `https://github.com/${repo}`, `refs/tags/${tag}`, `refs/tags/${tag}^{}`], { encoding: 'utf8' });
    const refs = new Map(out.split('\n').filter(Boolean).map(l => { const [sha, ref] = l.split('\t'); return [ref, sha] as const; }));
    // Annotated tags list the tag object plainly and the commit under ^{}; lightweight tags list the commit directly.
    cache.set(key, refs.get(`refs/tags/${tag}^{}`) ?? refs.get(`refs/tags/${tag}`) ?? null);
  }
  return cache.get(key)!;
};

const dir = '.github/workflows';
const pins = readdirSync(dir).filter(f => f.endsWith('.yml')).flatMap(f => parsePins(readFileSync(join(dir, f), 'utf8'), f));
let errors: string[];
try {
  errors = verifyPins(pins, resolve);
} catch (e) {
  console.error(`Could not reach GitHub to verify the pins (failing closed): ${(e as Error).message}`);
  process.exit(2);
}
if (errors.length) { console.error(errors.map(e => `✗ ${e}`).join('\n')); process.exit(1); }
console.log(`✓ ${pins.length} action pins verified against GitHub (${[...new Set(pins.map(p => p.repo))].join(', ')})`);
