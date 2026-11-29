import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

/** The parts of Electron's IpcMainInvokeEvent we need. Structural, so this file is testable without Electron. */
export interface SenderEvent {
  sender: { id: number; isDestroyed(): boolean };
  senderFrame: { url: string; parent: unknown | null } | null;
}

/**
 * Independent check, in the main process, that an IPC request really comes from OUR window showing OUR local page
 * (issue #8). Context isolation and the preload bridge are the first line of defence; this is the second.
 * Trusted = the app's single window, not destroyed, the top-level frame (no parent), showing exactly dist/ui/index.html
 * (a #route is fine; a query string, any file: host such as file://localhost/, or any other page/origin is not).
 */
export class SenderGuard {
  private readonly trustedPage: string;

  /**
   * @param trustedWebContentsId returns the app window's webContents id, or null if there is no live window
   * @param indexHtmlPath the app's own page: the only page whose frame is trusted
   */
  constructor(private readonly trustedWebContentsId: () => number | null, indexHtmlPath: string) {
    this.trustedPage = SenderGuard.normalise(resolve(indexHtmlPath));
  }

  /**
   * Decides whether an IPC message comes from the app's own window and its trusted local main frame.
   * @param e the message's sender and frame
   * @returns true only for the expected window, main frame and local app page
   */
  isTrusted(e: SenderEvent): boolean {
    try {
      const expectedId = this.trustedWebContentsId();
      if (expectedId === null || e.sender.id !== expectedId || e.sender.isDestroyed()) return false;
      const frame = e.senderFrame;
      if (!frame || frame.parent !== null) return false;       // missing frame or a sub-frame
      // The URL parser silently rewrites file://localhost/x to an empty host, so the RAW string must be the normal file:/// form.
      if (!/^file:\/\/\//i.test(frame.url)) return false;
      const url = new URL(frame.url);
      if (url.protocol !== 'file:' || url.search !== '' || url.host !== '') return false; // only the normal empty-host form file:///...
      return SenderGuard.normalise(fileURLToPath(url)) === this.trustedPage;
    } catch {
      return false; // unparseable URL or anything unexpected: not trusted
    }
  }

  /**
   * Makes a file path comparable: on Windows it lowercases the path (Windows paths ignore letter case); elsewhere the path is returned unchanged.
   * @param path the path to compare
   * @returns the normalised path
   */
  private static normalise(path: string): string {
    return process.platform === 'win32' ? path.toLowerCase() : path; // Windows paths are case-insensitive
  }
}
