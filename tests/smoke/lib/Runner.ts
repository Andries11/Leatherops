import type { Ctx, FailureContext, Scenario, ScenarioResult, SessionLike, SmokeOptions, StepResult } from './types.ts';
import type { SmokeLog } from './Log.ts';

/** Thrown (or raised through ctx.skip) to mark a scenario as skipped rather than failed. */
export class SkipScenario extends Error {
  readonly reason: string;
  constructor(reason: string) { super(reason); this.reason = reason; this.name = 'SkipScenario'; }
}

/** Wraps the error from a failing step so the runner knows WHICH step failed. */
class StepError extends Error {
  readonly step: string;
  readonly original: Error;
  constructor(step: string, original: Error) { super(original.message); this.step = step; this.original = original; this.name = 'StepError'; }
}

const asError = (e: unknown): Error => (e instanceof Error ? e : new Error(String(e)));
const EMPTY: FailureContext = { screenshot: null, dom: '', consoleErrors: [], appLogTail: [] };

/**
 * Runs one scenario against a freshly opened session. The first failing step stops the scenario and the failure context is captured
 * (screenshot, screen text, console errors, app log tail). The session is ALWAYS closed.
 */
export async function runScenario<S extends SessionLike>(
  scenario: Scenario<S>,
  deps: { log: SmokeLog; options: SmokeOptions; open: () => Promise<S>; now?: () => number },
): Promise<ScenarioResult> {
  const now = deps.now ?? Date.now;
  const started = now();
  const { log } = deps;
  const base = { id: scenario.id, title: scenario.title };
  const steps: StepResult[] = [];
  log.event('info', scenario.id, null, `START ${scenario.title}`);

  let session: S;
  try {
    session = await deps.open();
  } catch (e) {
    if (e instanceof SkipScenario) {
      log.event('warn', scenario.id, null, `SKIPPED: ${e.reason}`);
      return { ...base, status: 'skip', durationMs: now() - started, steps, skipReason: e.reason };
    }
    const message = asError(e).message;
    log.event('error', scenario.id, 'launch', `could not launch the app: ${message}`);
    return { ...base, status: 'fail', durationMs: now() - started, steps: [{ name: 'launch', status: 'fail', durationMs: 0 }], failure: { step: 'launch', message, context: { ...EMPTY } } };
  }

  let currentStep: string | null = null;
  const ctx: Ctx<S> = {
    scenarioId: scenario.id, session, options: deps.options, log,
    skip(reason: string): never { throw new SkipScenario(reason); },
    note(msg: string, data?: unknown): void { log.event('info', scenario.id, currentStep, msg, data); },
    async step<T>(name: string, fn: () => Promise<T>): Promise<T> {
      const t0 = now();
      currentStep = name;
      log.event('info', scenario.id, name, 'step started');
      try {
        const value = await fn();
        const durationMs = now() - t0;
        steps.push({ name, status: 'pass', durationMs });
        log.event('info', scenario.id, name, `step passed (${durationMs} ms)`);
        return value;
      } catch (e) {
        if (e instanceof SkipScenario) throw e;
        const durationMs = now() - t0;
        steps.push({ name, status: 'fail', durationMs });
        log.event('error', scenario.id, name, `step FAILED: ${asError(e).message}`);
        throw new StepError(name, asError(e));
      }
    },
  };

  try {
    await scenario.run(ctx);
    log.event('info', scenario.id, null, 'PASS');
    return { ...base, status: 'pass', durationMs: now() - started, steps };
  } catch (e) {
    if (e instanceof SkipScenario) {
      log.event('warn', scenario.id, null, `SKIPPED: ${e.reason}`);
      return { ...base, status: 'skip', durationMs: now() - started, steps, skipReason: e.reason };
    }
    const stepName = e instanceof StepError ? e.step : '(scenario code)';
    const message = e instanceof StepError ? e.original.message : asError(e).message;
    let context: FailureContext;
    try { context = await session.failureContext(); }
    catch (ce) { context = { ...EMPTY, dom: `(could not capture the screen: ${asError(ce).message})` }; }
    log.event('error', scenario.id, stepName, `FAIL: ${message}`, { screenshot: context.screenshot });
    return { ...base, status: 'fail', durationMs: now() - started, steps, failure: { step: stepName, message, context } };
  } finally {
    try { await session.close(); } catch (ce) { log.event('warn', scenario.id, null, `closing the app failed: ${asError(ce).message}`); }
  }
}
