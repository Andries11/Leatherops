// Smoke-test runner. Drives the real app with Playwright and writes logs meant to be read by a person or by Claude.
//
//   npm run smoke                                   the built app from this checkout (run `npm run build` first; on Linux use xvfb-run -a)
//   npm run smoke -- --exe "C:\path\to\Leather Quoting System.exe"            an installed app
//   npm run smoke -- --exe <new.exe> --upgrade-from <old.exe>                 also run the upgrade scenario (old version's data, new version)
//   options: --out <dir>  --only S01,S05  --data <dir>  --keep  --help
//
// Every run writes: report.md (read this first), run.jsonl (every event), summary.json, screenshots/, app-logs/.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, platform, release } from 'node:os';
import { join, resolve } from 'node:path';
import { AppSession } from './lib/Session.ts';
import { SmokeLog } from './lib/Log.ts';
import { runScenario, SkipScenario } from './lib/Runner.ts';
import { buildReport, exitCode, overallStatus } from './lib/Report.ts';
import { SCENARIOS } from './scenarios/index.ts';
import type { RunResult, ScenarioResult, SmokeOptions } from './lib/types.ts';

function parseArgs(argv: string[]): SmokeOptions & { help: boolean } {
  const get = (name: string): string | null => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : null; };
  const exe = get('--exe');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return {
    mode: exe ? 'installed' : 'dev', exe, upgradeFrom: get('--upgrade-from'),
    outDir: resolve(get('--out') ?? join('smoke-results', stamp)), dataDir: get('--data'),
    only: get('--only')?.split(',').map(s => s.trim().toUpperCase()).filter(Boolean) ?? null,
    keepData: argv.includes('--keep'), help: argv.includes('--help') || argv.includes('-h'),
  };
}

async function main(): Promise<number> {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { console.log(readFileSync(process.argv[1], 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n')); return 0; }
  if (opts.mode === 'dev' && !existsSync(resolve('dist', 'main', 'main.js'))) { console.error('The app is not built: run `npm run build` first.'); return 2; }
  const unknown = (opts.only ?? []).filter(id => !SCENARIOS.some(s => s.id === id));
  if (unknown.length) { console.error(`Unknown scenario id(s): ${unknown.join(', ')}. Known: ${SCENARIOS.map(s => s.id).join(', ')}`); return 2; }

  mkdirSync(opts.outDir, { recursive: true });
  const log = new SmokeLog(join(opts.outDir, 'run.jsonl'));
  const startedAt = new Date().toISOString();
  const env: Record<string, string> = { os: `${platform()} ${release()}`, node: process.version, mode: opts.mode, app: opts.mode === 'dev' ? 'dev build from this checkout' : opts.exe! };
  log.event('info', null, null, `smoke run starting (${opts.mode} mode), output in ${opts.outDir}`);
  if (opts.dataDir) log.event('warn', null, null, `--data given: ALL scenarios share ${opts.dataDir}. Never point this at real business data.`);

  const results: ScenarioResult[] = [];
  for (const scenario of SCENARIOS.filter(s => !opts.only || opts.only.includes(s.id))) {
    const dataDir = opts.dataDir ?? mkdtempSync(join(tmpdir(), 'lq-smoke-'));
    results.push(await runScenario(scenario, {
      log, options: opts,
      open: async () => {
        const old = scenario.startWith === 'upgradeFrom';
        if (old && !opts.upgradeFrom) throw new SkipScenario('needs --upgrade-from <path to the older installed app>');
        const session = await AppSession.launch({ mode: old ? 'installed' : opts.mode, exe: old ? opts.upgradeFrom : opts.exe, dataDir, outDir: opts.outDir, scenarioId: scenario.id, log });
        if (!old && !env.appVersion) env.appVersion = await session.appVersion().catch(() => 'unknown');
        return session;
      },
    }));
    if (!opts.keepData && !opts.dataDir) rmSync(dataDir, { recursive: true, force: true });
  }

  const run: RunResult = { info: { startedAt, finishedAt: new Date().toISOString(), env, options: { exe: opts.exe ?? '(dev build)', upgradeFrom: opts.upgradeFrom ?? '(none)', only: opts.only?.join(',') ?? '(all)' } }, scenarios: results };
  writeFileSync(join(opts.outDir, 'summary.json'), JSON.stringify(run, null, 2));
  writeFileSync(join(opts.outDir, 'report.md'), buildReport(run));
  console.log(`\n${overallStatus(run).toUpperCase()}: ${results.filter(r => r.status === 'pass').length} passed, ${results.filter(r => r.status === 'fail').length} failed, ${results.filter(r => r.status === 'skip').length} skipped`);
  console.log(`Read first: ${join(opts.outDir, 'report.md')}`);
  return exitCode(run);
}

main().then(code => process.exit(code), e => { console.error(e); process.exit(2); });
