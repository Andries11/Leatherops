import { describe, it, expect } from 'vitest';
import { windowTitle } from '../src/main/windowTitle';

// Ticket #59: the owner wants the version shown next to the name in the window's title bar.
// Each screen sets a page title like "Quotes · Leather Quoting System"; the version goes right after the app name.
describe('window title (#59)', () => {
  it('is the app name followed by the version with a "v"', () => {
    expect(windowTitle('0.3.0')).toBe('Leather Quoting System v0.3.0');
  });
  it('keeps the screen name and puts the version right after the app name', () => {
    expect(windowTitle('0.3.0', 'Quotes · Leather Quoting System')).toBe('Quotes · Leather Quoting System v0.3.0');
  });
  it('does not double a leading "v" in the version', () => {
    expect(windowTitle('v1.2.3')).toBe('Leather Quoting System v1.2.3');
  });
  it('does not add the version twice if the title already has it', () => {
    expect(windowTitle('0.3.0', 'Quotes · Leather Quoting System v0.3.0')).toBe('Quotes · Leather Quoting System v0.3.0');
  });
});
