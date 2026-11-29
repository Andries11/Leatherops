import { contextBridge, ipcRenderer } from 'electron';

// Sandboxed preload: the ONLY surface the UI can reach. Channel names are inlined because a
// sandboxed preload cannot require local files; tests/ipc.test.ts keeps them in sync with src/shared/ipc.ts.
contextBridge.exposeInMainWorld('lq', {
  call: (service: string, method: string, ...args: unknown[]) => ipcRenderer.invoke('lq:call', service, method, args),
  pickLogo: () => ipcRenderer.invoke('lq:pickLogo'),
  pdf: (kind: 'quote' | 'invoice', id: number, action: 'preview' | 'save') => ipcRenderer.invoke('lq:pdf', kind, id, action),
  createBackup: () => ipcRenderer.invoke('lq:createBackup'),
  restoreBackup: () => ipcRenderer.invoke('lq:restoreBackup'),
  openDataFolder: () => ipcRenderer.invoke('lq:openDataFolder'),
  exportDiagnostics: () => ipcRenderer.invoke('lq:exportDiagnostics'),
  openLogFolder: () => ipcRenderer.invoke('lq:openLogFolder'),
  openGuide: (language: 'en' | 'af') => ipcRenderer.invoke('lq:openGuide', language),
});
