import type { Result } from './core/ApiClient.js';

declare global {
  /** Bridge exposed by src/main/preload.ts. */
  interface Window {
    lq: {
      call(service: string, method: string, ...args: unknown[]): Promise<Result>;
      pickLogo(): Promise<Result<string | null>>;
      pdf(kind: 'quote' | 'invoice', id: number, action: 'preview' | 'save'): Promise<Result<string | null>>;
      createBackup(): Promise<Result<string | null>>;
      restoreBackup(): Promise<Result<boolean>>;
      openDataFolder(): Promise<Result>;
      exportDiagnostics(): Promise<Result<string | null>>;
      openLogFolder(): Promise<Result>;
      openGuide(language: 'en' | 'af'): Promise<Result>;
    };
  }
}
export {};
