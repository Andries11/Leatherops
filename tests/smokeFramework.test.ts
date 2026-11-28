// Requirements under test: GitHub issue #45 "Smoke-test module: Playwright scenarios against the real app, with logs written for Claude to read".
//   F1  The log is structured: every event is one JSON line with time, level, scenario, step and message, and is also echoed as readable text.
//   F2  The runner records each step (name, status, duration); the first failing step stops the scenario and captures everything needed to
//       understand it (step name, message, screenshot, screen text, console errors, the app's own log tail); a skip is a skip with a reason;
//       the app session is ALWAYS closed, even when launching or a step fails.
//   F3  The report is readable without any other file: environment, counts, one row per scenario, full failure context, skip reasons.
//       A run passes only if at least one scenario passed and none failed (skips alone are not a pass).
//   F4  The scenario list is well formed: unique ids S01.., titles, at least the 14 agreed scenarios, ids in order.
import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SmokeLog } from './smoke/lib/Log.ts';
import { runScenario, SkipScenario } from './smoke/lib/Runner.ts';
import { buildReport, exitCode, overallStatus } from './smoke/lib/Report.ts';
import type { FailureContext, RunResult, Scenario, ScenarioResult, SessionLike, SmokeOptions } from './smoke/lib/types.ts';
import { SCENARIOS } from './smoke/scenarios/index.ts';

const CONTEXT: FailureContext = { screenshot: '/out/shots/S99-fail.png', dom: 'Quotes\nNo quotes found.', consoleErrors: ['console.error: boom'], appLogTail: ['{"level":"ERROR","message":"db locked"}'] };
const OPTIONS: SmokeOptions = { mode: 'dev', exe: null, upgradeFrom: null, outDir: '/out', dataDir: null, only: null, keepData: false };

class FakeSession implements SessionLike {
  closed = 0; contextCalls = 0;
  async failureContext() { this.contextCalls++; return CONTEXT; }
  async close() { this.closed++; }
}
const sessionFor = (s: FakeSession) => async () => s;
const quietLog = () => new SmokeLog(null, () => undefined);
const ticking = () => { let t = 1000; return () => (t += 50); };

describe('F1 structured log', () => {
  it('writes one JSON line per event with time, level, scenario, step and message, and echoes readable text', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'lq-smoke-')), 'run.jsonl'); const echoed: string[] = [];
    const log = new SmokeLog(file, l => echoed.push(l));
    log.event('info', 'S01', 'launch', 'app started', { pid: 42 });
    log.event('error', null, null, 'something broke');
    const lines = readFileSync(file, 'utf8').trim().split('\n').map(l => JSON.parse(l));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ level: 'info', scenario: 'S01', step: 'launch', msg: 'app started', data: { pid: 42 } });
    expect(lines[0].t).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(lines[1]).toMatchObject({ level: 'error', scenario: null, step: null, msg: 'something broke' });
    expect(echoed[0]).toContain('S01'); expect(echoed[0]).toContain('app started'); expect(echoed[1]).toMatch(/ERROR/i);
    expect(log.events).toHaveLength(2);
  });
});

describe('F2 scenario runner', () => {
  const run = (scenario: Scenario<FakeSession>, session = new FakeSession(), open = sessionFor(session)) =>
    runScenario(scenario, { log: quietLog(), options: OPTIONS, open, now: ticking() }).then(result => ({ result, session }));

  it('a passing scenario records every step with its name, status and duration, and closes the session', async () => {
    const { result, session } = await run({ id: 'S90', title: 'passes', run: async c => { await c.step('one', async () => 1); await c.step('two', async () => 2); } });
    expect(result).toMatchObject({ id: 'S90', title: 'passes', status: 'pass' });
    expect(result.steps.map(s => [s.name, s.status])).toEqual([['one', 'pass'], ['two', 'pass']]);
    for (const s of result.steps) expect(s.durationMs).toBeGreaterThan(0);
    expect(result.failure).toBeUndefined(); expect(session.closed).toBe(1); expect(session.contextCalls).toBe(0);
  });

  it('step() returns the value of the step', async () => {
    let got = 0; await run({ id: 'S90', title: 't', run: async c => { got = await c.step('compute', async () => 41 + 1); } });
    expect(got).toBe(42);
  });

  it('the FIRST failing step stops the scenario, records its name and message, and captures the full failure context', async () => {
    let afterRan = false;
    const { result, session } = await run({ id: 'S91', title: 'fails', run: async c => {
      await c.step('good', async () => undefined);
      await c.step('bad', async () => { throw new Error('expected R4,050.00 but saw R4,500.00'); });
      await c.step('never', async () => { afterRan = true; });
    } });
    expect(result.status).toBe('fail'); expect(afterRan).toBe(false);
    expect(result.steps.map(s => [s.name, s.status])).toEqual([['good', 'pass'], ['bad', 'fail']]);
    expect(result.failure).toEqual({ step: 'bad', message: 'expected R4,050.00 but saw R4,500.00', context: CONTEXT });
    expect(session.contextCalls).toBe(1); expect(session.closed).toBe(1);
  });

  it('an exception outside any step is still a failure, named "(scenario code)"', async () => {
    const { result } = await run({ id: 'S92', title: 'throws', run: async () => { throw new Error('oops'); } });
    expect(result.status).toBe('fail'); expect(result.failure).toMatchObject({ step: '(scenario code)', message: 'oops' });
  });

  it('a failure to LAUNCH is reported as a failed "launch" step with no context, and nothing is left to close', async () => {
    let ran = false;
    const { result } = await run({ id: 'S93', title: 'cannot launch', run: async () => { ran = true; } }, new FakeSession(), async () => { throw new Error('exe not found'); });
    expect(ran).toBe(false); expect(result.status).toBe('fail');
    expect(result.failure).toMatchObject({ step: 'launch', message: 'exe not found' });
    expect(result.failure!.context).toEqual({ screenshot: null, dom: '', consoleErrors: [], appLogTail: [] });
  });

  it('skip() makes the scenario SKIPPED with its reason (not a failure) and still closes the session', async () => {
    const { result, session } = await run({ id: 'S94', title: 'skips', run: async c => { c.skip('needs --upgrade-from'); } });
    expect(result).toMatchObject({ status: 'skip', skipReason: 'needs --upgrade-from' }); expect(result.failure).toBeUndefined(); expect(session.closed).toBe(1);
  });

  it('SkipScenario thrown inside a step also skips, and no later step runs', async () => {
    const { result } = await run({ id: 'S95', title: 'skips in step', run: async c => { await c.step('check', async () => { throw new SkipScenario('not in this mode'); }); } });
    expect(result).toMatchObject({ status: 'skip', skipReason: 'not in this mode' });
  });

  it('if capturing the failure context itself fails, the scenario is still reported as failed with what is known', async () => {
    const session = new FakeSession(); session.failureContext = async () => { throw new Error('app already gone'); };
    const { result } = await run({ id: 'S96', title: 'dead app', run: async c => { await c.step('x', async () => { throw new Error('crashed'); }); } }, session);
    expect(result.status).toBe('fail'); expect(result.failure!.message).toBe('crashed'); expect(result.failure!.context.dom).toMatch(/app already gone/);
    expect(session.closed).toBe(1);
  });

  it('a launch that ends in SkipScenario (for example a missing --upgrade-from) is a skip, not a failure', async () => {
    const { result } = await run({ id: 'S98', title: 'cannot start without an old exe', run: async () => undefined }, new FakeSession(), async () => { throw new SkipScenario('needs --upgrade-from'); });
    expect(result).toMatchObject({ status: 'skip', skipReason: 'needs --upgrade-from' });
  });

  it('note() writes an observation to the log under the current scenario and step', async () => {
    const log = new SmokeLog(null, () => undefined);
    await runScenario({ id: 'S99', title: 'notes', run: async c => { await c.step('look around', async () => { c.note('what\'s new window was shown', { versions: ['0.3.0'] }); }); } },
      { log, options: OPTIONS, open: async () => new FakeSession(), now: ticking() });
    expect(log.events.find(e => e.msg === 'what\'s new window was shown')).toMatchObject({ level: 'info', scenario: 'S99', step: 'look around', data: { versions: ['0.3.0'] } });
  });

  it('a session whose close() throws does not turn a pass into a crash', async () => {
    const session = new FakeSession(); session.close = async () => { throw new Error('already closed'); };
    const { result } = await run({ id: 'S97', title: 'closes badly', run: async c => { await c.step('x', async () => 1); } }, session);
    expect(result.status).toBe('pass');
  });
});

const result = (id: string, status: ScenarioResult['status'], extra: Partial<ScenarioResult> = {}): ScenarioResult => ({ id, title: `title ${id}`, status, durationMs: 1500, steps: [{ name: 'a step', status: status === 'fail' ? 'fail' : 'pass', durationMs: 100 }], ...extra });
const runOf = (scenarios: ScenarioResult[]): RunResult => ({ info: { startedAt: '2026-11-28T10:00:00.000Z', finishedAt: '2026-11-28T10:01:00.000Z', env: { os: 'win32 10.0', node: 'v26.13.1', appVersion: '0.3.0', mode: 'installed' }, options: { exe: 'C:\\app.exe' } }, scenarios });

describe('F3 report', () => {
  const failing = result('S02', 'fail', { failure: { step: 'save settings', message: 'toast never appeared', context: CONTEXT } });
  const report = buildReport(runOf([result('S01', 'pass'), failing, result('S03', 'skip', { skipReason: 'needs --upgrade-from', steps: [] })]));

  it('starts with the environment and a one-line verdict with counts', () => {
    expect(report).toMatch(/^# Smoke test report/);
    expect(report).toContain('0.3.0'); expect(report).toContain('installed'); expect(report).toContain('win32 10.0');
    expect(report).toMatch(/1 passed.*1 failed.*1 skipped/i); expect(report).toMatch(/FAIL/);
  });
  it('has one table row per scenario with id, title, status and duration', () => {
    expect(report).toMatch(/\| S01 \| title S01 \| PASS \| 1\.5 s \|/);
    expect(report).toMatch(/\| S02 \| title S02 \| FAIL \|/);
    expect(report).toMatch(/\| S03 \| title S03 \| SKIP \|/);
  });
  it('shows the failure in full: failed step, message, screenshot path, screen text, console errors and the app log tail', () => {
    expect(report).toContain('save settings'); expect(report).toContain('toast never appeared'); expect(report).toContain('/out/shots/S99-fail.png');
    expect(report).toContain('No quotes found.'); expect(report).toContain('console.error: boom'); expect(report).toContain('db locked');
  });
  it('shows why a scenario was skipped', () => { expect(report).toContain('needs --upgrade-from'); });
  it('an all-green run says so and has no failure section', () => {
    const ok = buildReport(runOf([result('S01', 'pass'), result('S02', 'pass')]));
    expect(ok).toMatch(/PASS/); expect(ok).not.toMatch(/## Failures/);
  });

  it('overallStatus / exitCode: pass needs at least one pass and no fail; skips alone are NOT a pass', () => {
    expect(overallStatus(runOf([result('S01', 'pass'), result('S02', 'skip', { steps: [] })]))).toBe('pass');
    expect(overallStatus(runOf([result('S01', 'pass'), failing]))).toBe('fail');
    expect(overallStatus(runOf([result('S01', 'skip', { steps: [] })]))).toBe('fail');
    expect(overallStatus(runOf([]))).toBe('fail');
    expect(exitCode(runOf([result('S01', 'pass')]))).toBe(0); expect(exitCode(runOf([failing]))).toBe(1);
  });
});

describe('F4 the scenario list', () => {
  it('has at least the 14 agreed scenarios, ids S01.. unique and in order, each with a title', () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(14);
    const ids = SCENARIOS.map(s => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([...ids].sort());
    for (const s of SCENARIOS) { expect(s.id).toMatch(/^S\d{2}$/); expect(s.title.length).toBeGreaterThan(5); expect(typeof s.run).toBe('function'); }
    expect(ids[0]).toBe('S01');
  });
});
