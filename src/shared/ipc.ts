/** IPC contract between the preload bridge and the main process. */
export const CHANNELS = {
  call: 'lq:call',
  pickLogo: 'lq:pickLogo',
  pdf: 'lq:pdf',
  createBackup: 'lq:createBackup',
  restoreBackup: 'lq:restoreBackup',
  openDataFolder: 'lq:openDataFolder',
  exportDiagnostics: 'lq:exportDiagnostics',
  openLogFolder: 'lq:openLogFolder',
  openGuide: 'lq:openGuide',
} as const;

export type IpcResult<T = unknown> = { ok: true; value: T } | { ok: false; message: string };
export type PdfAction = 'preview' | 'save';
export type PdfKind = 'quote' | 'invoice';
