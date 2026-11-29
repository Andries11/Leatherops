import { Logger } from '../infra/Logger';
import { CHANNELS, IpcResult, PdfAction, PdfKind } from '../shared/ipc';
import type { PdfResult } from '../services/PdfService';
import type { SenderEvent, SenderGuard } from './SenderGuard';
import type { IpcRouter } from './IpcRouter';

export interface IpcLike { handle(channel: string, listener: (event: SenderEvent, ...args: any[]) => unknown): void }

/** Native-dialog / file-system operations, with the window already bound by the caller. */
export interface FilesPort {
  pickLogo(): Promise<IpcResult>; previewPdf(pdf: PdfResult): Promise<IpcResult>; savePdf(pdf: PdfResult): Promise<IpcResult>;
  createBackup(): Promise<IpcResult>; restoreBackup(): Promise<IpcResult>; openDataFolder(): Promise<IpcResult>;
  exportDiagnostics(): Promise<IpcResult>; openLogFolder(): Promise<IpcResult>;
}
export interface PdfPort { renderQuote(id: number): Promise<PdfResult>; renderInvoice(id: number): Promise<PdfResult> }

const DENIED: IpcResult = { ok: false, message: 'Request not allowed.' };

/**
 * Registers every privileged IPC handler behind the SAME sender check (issue #8). There is deliberately no way to
 * register a handler here without going through `guarded`. No Electron import, so the wiring is unit-tested.
 */
export class IpcRegistrar {
  constructor(private readonly deps: { guard: SenderGuard; router: IpcRouter; files: FilesPort; pdf: PdfPort; logger: Logger }) {}

  register(ipc: IpcLike): void {
    const { router, files, pdf } = this.deps;
    this.guarded(ipc, CHANNELS.call, 'call', (_e, service, method, args) => router.dispatch(service, method, args));
    this.guarded(ipc, CHANNELS.pickLogo, 'pickLogo', () => files.pickLogo());
    this.guarded(ipc, CHANNELS.pdf, 'pdf', async (_e, kind: PdfKind, id: number, action: PdfAction) => {
      if ((kind !== 'quote' && kind !== 'invoice') || !Number.isInteger(id) || (action !== 'preview' && action !== 'save')) throw new Error('bad pdf request');
      const doc = kind === 'quote' ? await pdf.renderQuote(id) : await pdf.renderInvoice(id);
      return action === 'save' ? files.savePdf(doc) : files.previewPdf(doc);
    });
    this.guarded(ipc, CHANNELS.createBackup, 'backup', () => files.createBackup());
    this.guarded(ipc, CHANNELS.restoreBackup, 'restore', () => files.restoreBackup());
    this.guarded(ipc, CHANNELS.openDataFolder, 'openDataFolder', () => files.openDataFolder());
    this.guarded(ipc, CHANNELS.exportDiagnostics, 'exportDiagnostics', () => files.exportDiagnostics());
    this.guarded(ipc, CHANNELS.openLogFolder, 'openLogFolder', () => files.openLogFolder());
  }

  private guarded(ipc: IpcLike, channel: string, label: string, run: (e: SenderEvent, ...a: any[]) => Promise<unknown>): void {
    ipc.handle(channel, async (event, ...args) => {
      if (!this.deps.guard.isTrusted(event)) {
        this.deps.logger.warn('rejected IPC from untrusted sender', { channel, url: event.senderFrame?.url ?? null });
        return DENIED;
      }
      try { return await run(event, ...args); } catch (e) { return this.deps.router.fail(e, label); }
    });
  }
}
