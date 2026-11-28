export type Result<T = unknown> = { ok: true; value: T } | { ok: false; message: string };

/** Error whose message is safe and friendly enough to show a non-technical user. */
export class UiError extends Error {}

/** The only class that talks to the preload bridge. Everything else uses typed calls from here. */
export class ApiClient {
  private unwrap<T>(r: Result<T>): T {
    if (!r.ok) throw new UiError(r.message);
    return r.value;
  }
  async call<T>(service: string, method: string, ...args: unknown[]): Promise<T> {
    return this.unwrap(await window.lq.call(service, method, ...args) as Result<T>);
  }
  async pdf(kind: 'quote' | 'invoice', id: number, action: 'preview' | 'save'): Promise<string | null> { return this.unwrap(await window.lq.pdf(kind, id, action)); }
  async pickLogo(): Promise<string | null> { return this.unwrap(await window.lq.pickLogo()); }
  async createBackup(): Promise<string | null> { return this.unwrap(await window.lq.createBackup()); }
  async restoreBackup(): Promise<boolean> { return this.unwrap(await window.lq.restoreBackup()); }
  async openDataFolder(): Promise<void> { this.unwrap(await window.lq.openDataFolder()); }
}
