import test from 'node:test';
import assert from 'node:assert/strict';

const events = {};
globalThis.window = { addEventListener: (name, run) => { events[name] = run; }, matchMedia: () => ({ matches: false }) };
const { showInstallBox } = await import('../src/lib/install.js');

function offer(outcome) {
  const box = { stopped: false, asked: 0, preventDefault() { this.stopped = true; }, prompt() { this.asked++; }, userChoice: Promise.resolve({ outcome }) };
  events.beforeinstallprompt(box);
  return box;
}
test('the install box waits for a tap, and says whether the person accepted', async () => {
  const box = offer('accepted');
  assert.equal(box.stopped, true); // The browser doesn't show it by itself.
  assert.equal(box.asked, 0);
  assert.equal(await showInstallBox(), true);
  assert.equal(box.asked, 1);
  offer('dismissed');
  assert.equal(await showInstallBox(), false);
});
