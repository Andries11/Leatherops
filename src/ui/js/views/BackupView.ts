import { View } from '../core/View.js';
import { h } from '../core/dom.js';

export class BackupView extends View {
  readonly title = 'Backup & restore';

  render(root: HTMLElement): void {
    root.append(
      h('header', { class: 'page-head' }, h('h1', {}, 'Backup & restore')),
      h('section', { class: 'panel' }, h('h2', {}, 'Back up your data'),
        h('p', {}, 'Saves all customers, products, quotes and invoices into one file. Keep copies on a USB drive or cloud folder. Exported PDFs are separate files and are not included.'),
        h('button', { class: 'btn btn-primary', onclick: async () => {
          const path = await this.attempt(() => this.s.api.createBackup());
          if (path) this.ctx.notify.success(`Backup saved to ${path}`);
        } }, 'Create backup…')),
      h('section', { class: 'panel' }, h('h2', {}, 'Restore from a backup'),
        h('p', {}, 'Replaces ALL current data with the backup. The file is checked first, and a safety copy of your current data is kept.'),
        h('button', { class: 'btn', onclick: async () => {
          const restored = await this.attempt(() => this.s.api.restoreBackup());
          if (restored) { this.ctx.notify.success('Backup restored.'); this.ctx.router.go('/dashboard'); } // screens always load fresh data
        } }, 'Restore backup…')),
      h('section', { class: 'panel' }, h('h2', {}, 'Where is my data?'),
        h('p', {}, 'Everything is stored on this computer. No account or internet connection is needed.'),
        h('button', { class: 'btn', onclick: () => void this.attempt(() => this.s.api.openDataFolder()) }, 'Open data folder')),
    );
  }
}
