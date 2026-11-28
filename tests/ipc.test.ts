import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Logger } from '../src/infra/Logger';
import { CHANNELS } from '../src/shared/ipc';
import { IpcRouter } from '../src/main/IpcRouter';
import { customerInput, memoryApp } from './helpers';

describe('IpcRouter', () => {
  const make = () => { const app = memoryApp(); return { app, router: new IpcRouter(app.ipcServices, new Logger(null)) }; };

  it('calls whitelisted service methods and returns values', async () => {
    const { router } = make();
    const r = await router.dispatch('CustomerService', 'create', [customerInput()]);
    expect(r).toMatchObject({ ok: true, value: { name: 'Thandi Nkosi' } });
  });
  it('turns validation errors into friendly messages', async () => {
    const { router } = make();
    expect(await router.dispatch('CustomerService', 'create', [customerInput({ name: '' })])).toEqual({ ok: false, message: 'Customer name is required.' });
  });
  it('hides unexpected errors behind a safe message', async () => {
    const { router } = make();
    const r = await router.dispatch('CustomerService', 'get', [undefined as unknown as number]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).not.toMatch(/SQLite|stack|at /);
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
