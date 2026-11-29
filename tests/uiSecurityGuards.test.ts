import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

// Review of PR #61 (ticket #80): guard the page and the preload bridge so a future change cannot quietly widen what the page may do.
//   G1  EVERY html file in the UI has a strict Content-Security-Policy: only the app itself, no inline script, no eval, no web address.
//   G2  The preload bridge exposes EXACTLY the agreed methods. Adding one is a security decision: it must be done on purpose, by changing this list.
//   G3  The preload only talks to Electron's ipcRenderer: it pulls in no Node modules.
const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const htmlFiles = readdirSync('src/ui/html').filter(f => f.endsWith('.html'));

describe('page security (#80)', () => {
  it('there is at least one html page to check', () => { expect(htmlFiles.length).toBeGreaterThan(0); });
  it.each(htmlFiles)('G1: %s has a strict CSP and no inline script or web address', file => {
    const html = read(`src/ui/html/${file}`);
    const csp = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)?.[1];
    expect(csp, `${file} has no Content-Security-Policy`).toBeDefined();
    expect(csp).toMatch(/default-src 'self'/);
    expect(csp).toMatch(/script-src 'self'(;|$)/);
    expect(csp).not.toMatch(/unsafe-eval|unsafe-inline|https?:|\*/);
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i);        // no inline script
    expect(html).not.toMatch(/\son[a-z]+\s*=/i);                       // no inline event handlers
    expect(html).not.toMatch(/https?:\/\//i);                          // no web address anywhere in the page
  });
});

describe('preload bridge (#80)', () => {
  const preload = read('src/main/preload.ts');
  it('G2: exposes exactly these methods and nothing else', () => {
    const body = /exposeInMainWorld\('lq', \{([\s\S]*?)\n\}\);/.exec(preload)?.[1] ?? '';
    const names = [...body.matchAll(/^\s{2}([A-Za-z]+):/gm)].map(m => m[1]).sort();
    expect(names).toEqual(['call', 'createBackup', 'exportDiagnostics', 'openDataFolder', 'openGuide', 'openLogFolder', 'pdf', 'pickLogo', 'restoreBackup']); // #97: diagnostics export + open log folder, both behind the sender guard
  });
  it('G3: imports only from "electron"', () => {
    const imports = [...preload.matchAll(/^import .* from '([^']+)'/gm)].map(m => m[1]);
    expect(imports).toEqual(['electron']);
    expect(preload).not.toMatch(/\brequire\(/);
  });
});
