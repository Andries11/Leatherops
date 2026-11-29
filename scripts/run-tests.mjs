// Runs the unit tests in two pools (ticket #160): the fast tests first, with every worker; then the heavy tests that start real git/bash/npm processes, at most
// two at a time, so they never starve the fast tests on a small runner (the flaky Windows timeouts). Nothing is skipped and no timeout is changed here.
// Usage: node scripts/run-tests.mjs [fast|heavy|all]      (default: all; extra arguments after the pool name go to vitest)
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const heavy = JSON.parse(readFileSync('tests/heavy-tests.json', 'utf8'));
const which = ['fast', 'heavy', 'all'].includes(process.argv[2]) ? process.argv[2] : 'all';
const extra = ['fast', 'heavy', 'all'].includes(process.argv[2]) ? process.argv.slice(3) : process.argv.slice(2);
const vitest = resolve('node_modules/vitest/vitest.mjs');
const run = args => spawnSync(process.execPath, [vitest, 'run', ...args, ...extra], { stdio: 'inherit' }).status ?? 1;

// Both pools always run, even when the first fails, so one run shows every failure.
let status = 0;
if (which !== 'heavy') { console.log('\n== Fast tests =='); status = Math.max(status, run(heavy.flatMap(f => ['--exclude', f]))); }
if (which !== 'fast') { console.log('\n== Heavy script tests (at most 2 at a time) =='); status = Math.max(status, run([...heavy, '--maxWorkers', '2'])); }
process.exit(status);
