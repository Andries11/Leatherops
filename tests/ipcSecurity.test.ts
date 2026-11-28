// Requirements under test come from GitHub issue #8 "Validate IPC senders before privileged main-process operations":
//   R1  A shared sender check on EVERY privileged IPC handler, allowing only the expected application window and its trusted local main frame.
//   R2  Reject unexpected frame URLs/origins and requests after the window is destroyed.
//   R3  Service and method exposure is an explicit allowlist, not renderer-supplied names + prototype inspection.
//   R4  Untrusted senders/frames cannot invoke data, file, backup, restore or PDF operations; normal UI calls continue to work.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Logger } from '../src/infra/Logger';
import { CHANNELS } from '../src/shared/ipc';
import { SenderGuard, SenderEvent } from '../src/main/SenderGuard';
import { IPC_ALLOWLIST } from '../src/main/ipcAllowlist';
import { IpcRouter } from '../src/main/IpcRouter';
import { IpcRegistrar } from '../src/main/IpcRegistrar';
import { customerInput, memoryApp, seedQuote } from './helpers';

const INDEX = join(process.cwd(), 'dist', 'ui', 'index.html');
const APP_URL = pathToFileURL(INDEX).href;
const WINDOW_ID = 7;

const event = (over: { id?: number; destroyed?: boolean; frame?: { url: string; parent: unknown | null } | null } = {}): SenderEvent => ({
  sender: { id: over.id ?? WINDOW_ID, isDestroyed: () => over.destroyed ?? false },
  senderFrame: over.frame === undefined ? { url: `${APP_URL}#/dashboard`, parent: null } : over.frame,
});

describe('R1/R2 SenderGuard: only the app window and its trusted local main frame', () => {
  const guard = new SenderGuard(() => WINDOW_ID, INDEX);

  it('accepts the app window, main frame, app page (any #route)', () => {
    expect(guard.isTrusted(event())).toBe(true);
    expect(guard.isTrusted(event({ frame: { url: `${APP_URL}#/quotes/12/edit`, parent: null } }))).toBe(true);
    expect(guard.isTrusted(event({ frame: { url: APP_URL, parent: null } }))).toBe(true);
  });

  it.each([
    ['another webContents', event({ id: 99 })],
    ['a destroyed sender', event({ destroyed: true })],
    ['a missing frame', event({ frame: null })],
    ['a sub-frame (has a parent)', event({ frame: { url: APP_URL, parent: {} } })],
    ['a remote https page', event({ frame: { url: 'https://evil.example/index.html', parent: null } })],
    ['a different local file', event({ frame: { url: pathToFileURL(join(process.cwd(), 'dist', 'ui', 'other.html')).href, parent: null } })],
    ['the app page with a query string', event({ frame: { url: `${APP_URL}?x=1`, parent: null } })],
    ['about:blank', event({ frame: { url: 'about:blank', parent: null } })],
    ['a data: URL', event({ frame: { url: 'data:text/html,<script>1</script>', parent: null } })],
    ['an unparseable URL', event({ frame: { url: 'not a url', parent: null } })],
  ])('rejects %s', (_name, ev) => { expect(guard.isTrusted(ev)).toBe(false); });

  it('rejects everything once the window is destroyed or does not exist (R2)', () => {
    expect(new SenderGuard(() => null, INDEX).isTrusted(event())).toBe(false);
  });
});

describe('R3 explicit allowlist of service methods', () => {
  const router = () => { const app = memoryApp(); return new IpcRouter(app.ipcServices, IPC_ALLOWLIST, new Logger(null)); };

  it('calls an allowlisted method', async () => {
    expect(await router().dispatch('CustomerService', 'create', [customerInput()])).toMatchObject({ ok: true, value: { name: 'Thandi Nkosi' } });
  });
  it.each([
    ['a real public method that is not on the allowlist', 'CustomerService', 'get'],
    ['a public method on PdfService', 'PdfService', 'renderQuote'],
    ['a service that is not exposed', 'BackupService', 'restoreBackup'],
    ['an inherited prototype method', 'CustomerService', 'hasOwnProperty'],
    ['toString', 'CustomerService', 'toString'],
    ['__proto__ as service', '__proto__', 'toString'],
    ['constructor', 'CustomerService', 'constructor'],
  ])('rejects %s', async (_n, s, m) => {
    expect(await router().dispatch(s, m, [])).toEqual({ ok: false, message: 'Unknown operation.' });
  });
  it('allowlist only names services and methods that exist (no stale entries)', () => {
    const app = memoryApp();
    for (const [service, methods] of Object.entries(IPC_ALLOWLIST)) {
      expect(Object.keys(app.ipcServices), `service ${service}`).toContain(service);
      for (const m of methods) expect(typeof (app.ipcServices[service] as Record<string, unknown>)[m], `${service}.${m}`).toBe('function');
    }
  });
});

describe('R4 normal UI calls keep working: every call the UI makes is allowlisted', () => {
  it('parses src/ui/js/core/Services.ts and checks each service.method', () => {
    const src = readFileSync('src/ui/js/core/Services.ts', 'utf8');
    const calls: [string, string][] = [];
    for (const m of src.matchAll(/'(\w+Service)',\s*(?:active \? '(\w+)' : '(\w+)'|'(\w+)')/g)) {
      for (const method of [m[2], m[3], m[4]]) if (method) calls.push([m[1], method]);
    }
    expect(calls.length).toBeGreaterThan(25); // sanity: the parser actually found the UI's calls
    for (const [service, method] of calls) expect(IPC_ALLOWLIST[service], `${service}.${method} must be allowlisted`).toContain(method);
  });
});

describe('R1/R4 every privileged handler rejects untrusted senders', () => {
  const setup = () => {
    const app = memoryApp();
    const logger = new Logger(null);
    const router = new IpcRouter(app.ipcServices, IPC_ALLOWLIST, logger);
    const files = { pickLogo: vi.fn(async () => ({ ok: true as const, value: null })), previewPdf: vi.fn(async () => ({ ok: true as const, value: 'p' })), savePdf: vi.fn(async () => ({ ok: true as const, value: null })),
      createBackup: vi.fn(async () => ({ ok: true as const, value: null })), restoreBackup: vi.fn(async () => ({ ok: true as const, value: true })), openDataFolder: vi.fn(async () => ({ ok: true as const, value: 'd' })) };
    const pdf = { renderQuote: vi.fn(async () => ({ fileName: 'Quote-QT-000001.pdf', data: Buffer.from('%PDF-') })), renderInvoice: vi.fn(async () => ({ fileName: 'i.pdf', data: Buffer.from('%PDF-') })) };
    const handlers = new Map<string, (e: SenderEvent, ...a: unknown[]) => Promise<unknown>>();
    const guard = new SenderGuard(() => WINDOW_ID, INDEX);
    new IpcRegistrar({ guard, router, files, pdf, logger }).register({ handle: (c, l) => { handlers.set(c, l as never); } });
    return { app, files, pdf, handlers };
  };
  const DENIED = { ok: false, message: 'Request not allowed.' };
  const bad = [event({ id: 99 }), event({ frame: { url: 'https://evil.example/', parent: null } }), event({ frame: { url: APP_URL, parent: {} } }), event({ destroyed: true })];
  const ARGS: Record<string, unknown[]> = {
    [CHANNELS.call]: ['CustomerService', 'create', [customerInput()]], [CHANNELS.pickLogo]: [], [CHANNELS.pdf]: ['quote', 1, 'save'],
    [CHANNELS.createBackup]: [], [CHANNELS.restoreBackup]: [], [CHANNELS.openDataFolder]: [],
  };

  it('registers a handler for every channel in the shared contract', () => {
    expect([...setup().handlers.keys()].sort()).toEqual(Object.values(CHANNELS).sort());
  });

  it.each(Object.values(CHANNELS))('%s: untrusted senders get "Request not allowed." and nothing runs', async (channel) => {
    for (const ev of bad) {
      const { app, files, pdf, handlers } = setup();
      expect(await handlers.get(channel)!(ev, ...ARGS[channel]), `${channel} with ${JSON.stringify(ev.senderFrame)}`).toEqual(DENIED);
      for (const fn of [...Object.values(files), ...Object.values(pdf)]) expect(fn).not.toHaveBeenCalled();
      expect(app.customerService.search('')).toHaveLength(0); // the data call did not run either
    }
  });

  it('trusted senders still work: data call, PDF preview/save, backup, restore, logo, data folder', async () => {
    const { app, files, pdf, handlers } = setup();
    const { quote } = seedQuote(app);
    const ok = event();
    expect(await handlers.get(CHANNELS.call)!(ok, 'CustomerService', 'create', [customerInput({ name: 'Via IPC' })])).toMatchObject({ ok: true, value: { name: 'Via IPC' } });
    await handlers.get(CHANNELS.pdf)!(ok, 'quote', quote.id, 'preview');
    expect(pdf.renderQuote).toHaveBeenCalledWith(quote.id); expect(files.previewPdf).toHaveBeenCalledTimes(1);
    await handlers.get(CHANNELS.pdf)!(ok, 'invoice', 5, 'save');
    expect(pdf.renderInvoice).toHaveBeenCalledWith(5); expect(files.savePdf).toHaveBeenCalledTimes(1);
    await handlers.get(CHANNELS.createBackup)!(ok); expect(files.createBackup).toHaveBeenCalled();
    await handlers.get(CHANNELS.restoreBackup)!(ok); expect(files.restoreBackup).toHaveBeenCalled();
    await handlers.get(CHANNELS.pickLogo)!(ok); expect(files.pickLogo).toHaveBeenCalled();
    await handlers.get(CHANNELS.openDataFolder)!(ok); expect(files.openDataFolder).toHaveBeenCalled();
  });

  it('rejects a malformed PDF request even from a trusted sender', async () => {
    const { handlers, pdf } = setup();
    expect(await handlers.get(CHANNELS.pdf)!(event(), 'nope', 1, 'save')).toMatchObject({ ok: false });
    expect(await handlers.get(CHANNELS.pdf)!(event(), 'quote', 1.5, 'save')).toMatchObject({ ok: false });
    expect(pdf.renderQuote).not.toHaveBeenCalled();
  });
});
