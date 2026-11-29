import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

// Ticket #71, owner request: "method and class level comments to describe the purpose of the method and/or class, record inputs and outputs",
// and files small enough to stop merge conflicts.
//   DC1  Every class and every method in the quote builder has a doc comment (/** ... */) directly above it.
//   DC2  Every parameter is described with `@param name`.
//   DC3  Every method that returns something declares its return type AND describes it with `@returns`.
//   DC4  The quote builder is split into small files (at most 250 lines each).
//   DC5  (#148, Frenchie's review) The same rule holds for every file in src/main and src/infra, the code that carries the safety rules.
const DIR = 'src/ui/js/views/quote-builder';
const files = (): string[] => [...(existsSync(DIR) ? readdirSync(DIR).filter(f => f.endsWith('.ts')).map(f => `${DIR}/${f}`) : []), 'src/ui/js/views/QuoteBuilderView.ts'];
const read = (f: string) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

const CLASS = /^(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+(\w+)/;
const METHOD = /^ {2}(?:(?:private|public|protected|static|async|readonly|override)\s+)*(?:(?:get|set)\s+)?(constructor|[A-Za-z_]\w*)\s*(?:<[^>(]*>)?\s*\(/;     // an optional <T> after the name: generic methods count too
const NOT_METHODS = new Set(['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'super', 'UNIQUE']);   // UNIQUE( is SQL inside a template string, not a method

/** Reads the text of the parameter list starting at the "(" of `lines[i]` (it may continue on later lines) and what follows it up to the "{". */
function signature(lines: string[], i: number): { params: string; returns: string | null } {
  let text = lines.slice(i, i + 12).join('\n');
  const open = text.indexOf('(');
  let depth = 0, end = -1;
  for (let k = open; k < text.length; k++) { if (text[k] === '(') depth++; else if (text[k] === ')' && --depth === 0) { end = k; break; } }
  const params = text.slice(open + 1, end);
  const after = text.slice(end + 1);
  const m = /^\s*:\s*([^{;]+?)\s*[{;]/.exec(after);       // a method body starts with {, an interface member ends with ;
  return { params, returns: m ? m[1] : null };
}
function paramNames(params: string): string[] {
  const parts: string[] = []; let depth = 0, cur = '';
  // An arrow's > is not a closing bracket, so "=>" is replaced before the brackets are counted (#148).
  for (const ch of params.replace(/=>/g, '=_')) { if ('(<[{'.includes(ch)) depth++; if (')>]}'.includes(ch)) depth--; if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch; }
  if (cur.trim()) parts.push(cur);
  return parts.map(p => p.replace(/\/\*.*?\*\//g, '').replace(/^\s*(?:(?:public|private|protected|readonly)\s+)+/, '')).map(p => /^\s*(?:\.\.\.)?(\w+)/.exec(p)?.[1] ?? '').filter(Boolean);
}
/** The doc comment directly above line i, or null. */
function docAbove(lines: string[], i: number): string | null {
  let j = i - 1;
  if (j < 0 || !lines[j].trim().endsWith('*/')) return null;
  let k = j; while (k >= 0 && !lines[k].trim().startsWith('/**')) k--;
  return k < 0 ? null : lines.slice(k, j + 1).join('\n');
}

export function docProblems(file: string): string[] {
  const lines = read(file).split('\n'); const out: string[] = [];
  lines.forEach((line, i) => {
    const c = CLASS.exec(line);
    if (c && !docAbove(lines, i)) out.push(`${file}:${i + 1} class ${c[1]} has no doc comment`);
    const m = METHOD.exec(line);
    if (!m || NOT_METHODS.has(m[1])) return;
    const name = m[1], where = `${file}:${i + 1} ${name}()`;
    const doc = docAbove(lines, i);
    if (!doc) { out.push(`${where} has no doc comment`); return; }
    const sig = signature(lines, i);
    for (const p of paramNames(sig.params)) if (!new RegExp(`@param\\s+${p}\\b`).test(doc)) out.push(`${where}: @param ${p} is missing`);
    if (name !== 'constructor') {
      if (sig.returns === null) out.push(`${where} does not declare its return type`);
      else if (!/^(void|Promise<void>)$/.test(sig.returns) && !/@returns?\b/.test(doc)) out.push(`${where}: @returns is missing`);
    }
  });
  return out;
}

describe('code documentation (#71)', () => {
  it('there are quote-builder files to check', () => { expect(files().length).toBeGreaterThan(4); });
  it('DC1-DC3: every class and method says what it is for, what goes in and what comes out', () => {
    for (const f of files()) expect(docProblems(f), f).toEqual([]);
  });
  it('DC5: every class and method in src/main and src/infra is documented', () => {
    const all = ['src/main', 'src/infra'].flatMap(d => readdirSync(d).filter(f => f.endsWith('.ts')).map(f => `${d}/${f}`));
    expect(all.length).toBeGreaterThan(15);
    for (const f of all) expect(docProblems(f), f).toEqual([]);
  });
  it('DC4: every quote-builder file is at most 250 lines', () => {
    for (const f of files()) expect(read(f).split('\n').length, `${f} is too long`).toBeLessThanOrEqual(250);
  });
  it('the checker does not invent parameters: arrow functions and object literals in a default value are one parameter (#148)', () => {
    expect(docProblems('tests/fixtures/documented-sample.ts')).toEqual([]);
  });
  it('the checker itself notices a missing comment, a missing @param and a missing @returns', () => {
    const bad = docProblems('tests/fixtures/undocumented-sample.ts');
    expect(bad.join('\n')).toMatch(/Sample has no doc comment/);
    expect(bad.join('\n')).toMatch(/@param amount is missing/);
    expect(bad.join('\n')).toMatch(/@returns is missing/);
    expect(bad.join('\n')).toMatch(/does not declare its return type/);
    expect(bad.join('\n')).toMatch(/wrap\(\): @param fn is missing/);                 // #148 (Frenchie): a generic method is checked too
    expect(bad.join('\n')).toMatch(/wrap\(\): @returns is missing/);
  });
});
