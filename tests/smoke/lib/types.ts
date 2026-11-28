import type { SmokeLog } from './Log.ts';

/** How the run was configured on the command line. */
export interface SmokeOptions {
  /** 'dev' drives the built app from this checkout; 'installed' drives a packaged app given by `exe`. */
  mode: 'dev' | 'installed';
  exe: string | null;
  /** An OLDER packaged app, used by the upgrade scenario to create data that the newer app must then read. */
  upgradeFrom: string | null;
  outDir: string;
  /** Explicit user-data folder. Default is a fresh temporary one per scenario, so real data is never touched. */
  dataDir: string | null;
  only: string[] | null;
  keepData: boolean;
}

/** Everything needed to understand a failure without re-running it. */
export interface FailureContext {
  screenshot: string | null;
  /** The visible text of the page (and of any open dialog) at the moment of failure. */
  dom: string;
  consoleErrors: string[];
  appLogTail: string[];
}

export interface StepResult { name: string; status: 'pass' | 'fail'; durationMs: number }

export interface ScenarioResult {
  id: string;
  title: string;
  status: 'pass' | 'fail' | 'skip';
  durationMs: number;
  steps: StepResult[];
  skipReason?: string;
  failure?: { step: string; message: string; context: FailureContext };
}

export interface RunInfo {
  startedAt: string;
  finishedAt: string;
  env: Record<string, string>;
  options: Record<string, string>;
}

export interface RunResult { info: RunInfo; scenarios: ScenarioResult[] }

/** What the runner needs from an app session; the real one is AppSession, tests use a fake. */
export interface SessionLike {
  failureContext(): Promise<FailureContext>;
  close(): Promise<void>;
}

export interface Ctx<S extends SessionLike> {
  scenarioId: string;
  session: S;
  options: SmokeOptions;
  log: SmokeLog;
  /** Runs one named step: logged, timed, and the first failure stops the scenario. */
  step<T>(name: string, fn: () => Promise<T>): Promise<T>;
  /** Marks the scenario as skipped (not failed) with a reason. */
  skip(reason: string): never;
  /** Writes an observation to the run log under the current scenario and step (for things worth knowing that are not pass/fail). */
  note(msg: string, data?: unknown): void;
}

export interface Scenario<S extends SessionLike> {
  id: string;
  title: string;
  /** 'upgradeFrom' starts the session with the OLDER app (needs --upgrade-from) so the scenario can then switch to the app under test. */
  startWith?: 'default' | 'upgradeFrom';
  run(ctx: Ctx<S>): Promise<void>;
}
