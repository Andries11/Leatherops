// Ticket #141, owner request: "make sure the what's new screen has a scroller for long updates". Requirements (the real-window behaviour is
// proven by tests/e2e/steps/launch2/00-whats-new-scrolls.mjs):
//   S1 The list of changes scrolls inside the window (its own max height and vertical scroll), so the title and the "Got it" button stay in view.
//   S2 The scrolling list can be reached with the keyboard (focusable) and has a name for screen readers.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

describe("what's new window scrolls (#141)", () => {
  it('S1 .whatsnew has its own max-height and vertical scroll', () => {
    const rule = /(^|\n)\.whatsnew \{([^}]*)\}/.exec(read('src/ui/css/app.css'))?.[2] ?? '';
    expect(rule).toMatch(/max-height:\s*\d+(vh|px)/);
    expect(rule).toMatch(/overflow-y:\s*auto/);
  });
  it('S2 the scrolling list is keyboard-reachable and labelled', () => {
    const src = read('src/ui/js/views/WhatsNewPrompt.ts');
    expect(src).toMatch(/tabindex:\s*['"]?0/);
    expect(src).toMatch(/role:\s*'region'/);
    expect(src).toMatch(/'aria-label':/);
  });
});
