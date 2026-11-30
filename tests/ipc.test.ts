import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Logger } from '../src/infra/Logger';
import { CHANNELS } from '../src/shared/ipc';
import { IpcRouter } from '../src/main/IpcRouter';
import { IPC_ALLOWLIST } from '../src/main/ipcAllowlist';
import { customerInput, memoryApp } from './helpers';

describe('IpcRouter', () => {
  const make = () => { const app = memoryApp(); return { app, router: new IpcRouter(app.ipcServices, IPC_ALLOWLIST, new Logger(null)) }; };

  it('calls whitelisted service methods and returns values', async () => {
    const { router } = make();
    const r = await router.dispatch('CustomerService', 'create', [customerInput()]);
    expect(r).toMatchObject({ ok: true, value: { name: 'Thandi Nkosi' } });
  });
  it('turns validation errors into friendly messages', async () => {
    const { router } = make();
    expect(await router.dispatch('CustomerService', 'create', [customerInput({ name: '' })])).toEqual({ ok: false, message: 'Customer name is required.' });
  });
  it('hides unexpected errors behind a safe message (spec §8)', async () => {
    const { router } = make();
    // CHANGED in #120: the old trigger (an object where search text is expected) is now refused earlier by the central argument rule ("Bad request.").
    // QuoteService.calculate with items that are not a list passes the central check (it only requires an object) and then crashes inside the
    // service (TypeError, not a ValidationError): still the unexpected-error path this requirement (spec §8) is about.
    const r = await router.dispatch('QuoteService', 'calculate', [{ items: 5 }]);
    expect(r).toEqual({ ok: false, message: 'Something went wrong. Your data is safe. Details were written to the log file.' });
  });
  it.each([
    ['PdfService', 'renderQuote'], ['BackupService', 'restoreBackup'], ['CustomerService', 'constructor'],
    ['CustomerService', '_clean'], ['CustomerService', 'repo'], ['__proto__', 'toString'], ['Nope', 'x'],
  ])('blocks %s.%s', async (s, m) => {
    const { router } = make();
    expect(await router.dispatch(s, m, [])).toMatchObject({ ok: false, message: 'Unknown operation.' });
  });
  it('preload channel names match the shared contract', () => {
    const preload = readFileSync('src/main/preload.ts', 'utf8');
    for (const channel of Object.values(CHANNELS)) expect(preload).toContain(`'${channel}'`);
  });
});
