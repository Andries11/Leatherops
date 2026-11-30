// Ticket #1 (icon part; owner supplied the artwork). Requirements:
//   I1 The Windows icon file build/icon.ico is a valid ICO that contains a 256x256 image (Windows and the installer need it) and the small sizes.
//   I2 build/icon.png is a 512x512 PNG with an alpha channel (transparent corners, no black box around the rounded tile).
//   I3 The installer configuration points at the icon, so the app no longer shows the default Electron icon.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('app icon (#1)', () => {
  const ico = readFileSync('build/icon.ico');
  it('I1 is a valid ICO with 256 px and small sizes', () => {
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2)]).toEqual([0, 1]);                       // reserved 0, type 1 = icon
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => ico[6 + 16 * i] || 256);             // 0 in the header means 256
    expect(sizes).toContain(256);
    for (const s of [16, 32, 48]) expect(sizes).toContain(s);
  });
  it('I2 icon.png is 512x512 RGBA', () => {
    const png = readFileSync('build/icon.png');
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([512, 512]);
    expect(png[25]).toBe(6);                                                                    // colour type 6 = RGBA
  });
  it('I3 electron-builder uses the icon', () => {
    expect(JSON.parse(readFileSync('package.json', 'utf8')).build.win.icon).toBe('build/icon.ico');
  });
});
