// What's new window with several missed versions (#141): lists every version since the last one seen, newest first, and the list SCROLLS in a small window
// while the title and the "Got it" button stay in view. This step runs before 01-update-notice and leaves the window open for it.
import assert from 'node:assert/strict';

export default async function (t) {
  const { win, app, step } = t;

  await step('the what\'s new window lists several missed versions newest first, and scrolls in a small window (#141)', async () => {
    await win.waitForSelector('.modal .whatsnew');
    const versions = (await win.locator('.modal .whatsnew h3').allTextContents()).map(h => /^Version (\d+\.\d+\.\d+)/.exec(h)?.[1]);
    assert.ok(versions.length >= 2 && versions.every(Boolean), `at least two missed versions are listed, got ${JSON.stringify(versions)}`);
    const sorted = [...versions].sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    assert.deepEqual(versions, sorted, 'newest version first');

    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1000, 380));
    await win.waitForTimeout(300);
    const box = await win.evaluate(() => {
      const list = document.querySelector('.modal .whatsnew'); const btn = [...document.querySelectorAll('.modal button')].find(b => b.textContent === 'Got it');
      const title = document.querySelector('.modal h2'); const r = el => el.getBoundingClientRect();
      return { overflowY: getComputedStyle(list).overflowY, scrollable: list.scrollHeight > list.clientHeight, tabindex: list.getAttribute('tabindex'), label: list.getAttribute('aria-label'),
        buttonBottom: r(btn).bottom, titleTop: r(title).top, viewport: window.innerHeight };
    });
    assert.ok(['auto', 'scroll'].includes(box.overflowY), `the list scrolls by itself (overflow-y: ${box.overflowY})`);
    assert.ok(box.scrollable, 'with a small window the list is longer than its box, so it must scroll');
    assert.equal(box.tabindex, '0', 'the list can be reached with the keyboard'); assert.ok(box.label, 'the list has a name for screen readers');
    assert.ok(box.buttonBottom <= box.viewport, `the Got it button stays inside the window (bottom ${box.buttonBottom} of ${box.viewport})`);
    assert.ok(box.titleTop >= 0, 'the title stays inside the window');

    await win.evaluate(() => { const l = document.querySelector('.modal .whatsnew'); l.scrollTop = l.scrollHeight; });
    const last = win.locator('.modal .whatsnew h3').last();
    assert.ok(await last.isVisible(), 'after scrolling down the oldest listed version is visible');
    await win.evaluate(() => { document.querySelector('.modal .whatsnew').scrollTop = 0; });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1200, 800));
  });
}
