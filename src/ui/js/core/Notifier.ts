import { h } from './dom.js';
import { Tracker } from './Tracker.js';

/** Toast messages. Errors stay up longer so they can be read. */
export class Notifier {
  constructor(private readonly host: HTMLElement) {}
  success(message: string): void { this.show(message, 'ok', 3000); }
  error(message: string): void { Tracker.send('error', 'toast', message); this.show(message, 'err', 7000); }
  private show(message: string, kind: 'ok' | 'err', ms: number): void {
    const t = h('div', { class: `toast toast-${kind}` }, message);
    this.host.append(t);
    while (this.host.children.length > 3) this.host.firstElementChild?.remove(); // never let toasts bury the screen
    setTimeout(() => t.remove(), ms);
  }
}
