import type { RunResult, ScenarioResult } from './types.ts';

const seconds = (ms: number): string => (ms < 60_000 ? `${(ms / 1000).toFixed(1)} s` : `${(ms / 60_000).toFixed(1)} min`);
const count = (run: RunResult, status: ScenarioResult['status']): number => run.scenarios.filter(s => s.status === status).length;
const fence = (text: string): string => '```\n' + (text.trim() === '' ? '(empty)' : text.trimEnd()) + '\n```';

/** A run passes only if at least one scenario passed and none failed. Skips alone are NOT a pass. */
export function overallStatus(run: RunResult): 'pass' | 'fail' {
  return count(run, 'pass') > 0 && count(run, 'fail') === 0 ? 'pass' : 'fail';
}

export const exitCode = (run: RunResult): number => (overallStatus(run) === 'pass' ? 0 : 1);

/** Markdown report that can be read on its own: environment, verdict, one row per scenario, full context for every failure. */
export function buildReport(run: RunResult): string {
  const total = run.scenarios.length;
  const out: string[] = [];
  out.push('# Smoke test report', '');
  out.push(`**Result: ${overallStatus(run).toUpperCase()}**: ${count(run, 'pass')} passed, ${count(run, 'fail')} failed, ${count(run, 'skip')} skipped (of ${total} scenarios)`, '');
  out.push(`- Started: ${run.info.startedAt}`, `- Finished: ${run.info.finishedAt}`);
  for (const [k, v] of Object.entries(run.info.env)) out.push(`- ${k}: ${v}`);
  for (const [k, v] of Object.entries(run.info.options)) out.push(`- option ${k}: ${v}`);
  out.push('', '## Scenarios', '', '| ID | Scenario | Result | Time |', '|---|---|---|---|');
  for (const s of run.scenarios) out.push(`| ${s.id} | ${s.title} | ${s.status.toUpperCase()} | ${seconds(s.durationMs)} |`);

  const failed = run.scenarios.filter(s => s.status === 'fail');
  if (failed.length) {
    out.push('', '## Failures');
    for (const s of failed) {
      const f = s.failure!;
      out.push('', `### ${s.id} ${s.title}`, '', `- **Failed step:** ${f.step}`, `- **Message:** ${f.message}`, `- **Screenshot:** ${f.context.screenshot ?? '(none)'}`);
      out.push('- **Steps:** ' + (s.steps.map(x => `${x.status === 'pass' ? 'ok' : 'FAILED'} "${x.name}" (${x.durationMs} ms)`).join(', ') || '(none ran)'));
      out.push('', 'Screen text at the moment of failure:', fence(f.context.dom));
      out.push('', 'Console errors:', fence(f.context.consoleErrors.join('\n')));
      out.push('', 'The app\'s own log (last lines):', fence(f.context.appLogTail.join('\n')));
    }
  }

  const skipped = run.scenarios.filter(s => s.status === 'skip');
  if (skipped.length) {
    out.push('', '## Skipped', '');
    for (const s of skipped) out.push(`- ${s.id} ${s.title}: ${s.skipReason ?? '(no reason given)'}`);
  }
  return out.join('\n') + '\n';
}
