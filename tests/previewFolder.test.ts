// Ticket #149 (Frenchie's review of PR #113, point 6): preview PDFs hold customer data and must not pile up in the temp folder. Requirements:
//   F1 clear() deletes everything inside the preview folder (files and sub-folders) and leaves the folder itself usable.
//   F2 It never touches anything outside that folder: not siblings, not the parent.
//   F3 It refuses a folder that is not named "leather-quoting-preview" (a wrong path can never wipe something else).
//   F4 A missing folder is fine, and a file that cannot be deleted (a PDF viewer still has it open on Windows) does not throw: the next start tries again.
//   F5 The app clears it when it starts and when it quits, and previews are written into this same folder.
import { describe, it, expect } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PREVIEW_FOLDER_NAME, PreviewFolder } from '../src/main/PreviewFolder';

const root = () => mkdtempSync(join(tmpdir(), 'lq-prev-'));
const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

describe('PreviewFolder (#149)', () => {
  it('F1 clear() empties the folder, including sub-folders, and keeps it usable', () => {
    const r = root(); const dir = join(r, PREVIEW_FOLDER_NAME); mkdirSync(join(dir, 'sub'), { recursive: true });
    writeFileSync(join(dir, 'Quote-1.pdf'), 'pdf'); writeFileSync(join(dir, 'sub', 'Invoice-2.pdf'), 'pdf');
    const folder = new PreviewFolder(dir); folder.clear();
    expect(readdirSync(dir)).toEqual([]);
    writeFileSync(join(dir, 'again.pdf'), 'x');                                    // still usable
  });
  it('F2 never touches siblings or the parent', () => {
    const r = root(); const dir = join(r, PREVIEW_FOLDER_NAME); mkdirSync(dir);
    writeFileSync(join(r, 'keep-me.txt'), 'x'); mkdirSync(join(r, 'other')); writeFileSync(join(r, 'other', 'a.pdf'), 'x'); writeFileSync(join(dir, 'p.pdf'), 'x');
    new PreviewFolder(dir).clear();
    expect(existsSync(join(r, 'keep-me.txt'))).toBe(true); expect(existsSync(join(r, 'other', 'a.pdf'))).toBe(true);
  });
  it('F3 refuses a folder with any other name', () => {
    const r = root(); const dir = join(r, 'Documents'); mkdirSync(dir); writeFileSync(join(dir, 'precious.docx'), 'x');
    expect(() => new PreviewFolder(dir)).toThrow(/leather-quoting-preview/);
    expect(existsSync(join(dir, 'precious.docx'))).toBe(true);
  });
  it('F4 a missing folder is fine, and clearing never throws', () => {
    expect(() => new PreviewFolder(join(root(), PREVIEW_FOLDER_NAME)).clear()).not.toThrow();
  });
  it('F5 the app clears it at start and at quit, and writes previews into the same folder', () => {
    const main = read('src/main/main.ts'); const files = read('src/main/FileActions.ts');
    expect(main).toMatch(/previews\.clear\(\)/);
    expect(main.match(/previews\.clear\(\)/g)!.length).toBeGreaterThanOrEqual(2);       // at start and in before-quit
    expect(main).toMatch(/before-quit[^\n]*previews\.clear\(\)/);
    expect(files).not.toMatch(/'leather-quoting-preview'/);                              // the name lives in one place only
    expect(files).toMatch(/this\.previews\.path/);
  });
});
