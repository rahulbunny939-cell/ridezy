import test from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { generateVAPIDKeys } from 'web-push';
import { setup } from './server-harness.js';

const { alertFor, pushAddress, pushReady, pushTo, sendToDevices } = await import('../src/lib/push.server.js');
const { pushKey, saveDevice, forgetDevice } = await import('../src/lib/device-fns.js');
const { notify } = await import('../src/lib/ride-events.server.js');
const ece = createRequire(createRequire(import.meta.url).resolve('web-push'))('http_ece');

const keys = generateVAPIDKeys();
const on = () => Object.assign(process.env, { RIDEZY_PUSH_PUBLIC_KEY: keys.publicKey, RIDEZY_PUSH_PRIVATE_KEY: keys.privateKey });
const off = () => { delete process.env.RIDEZY_PUSH_PUBLIC_KEY; delete process.env.RIDEZY_PUSH_PRIVATE_KEY; };
function phone(name) {
  const pair = createECDH('prime256v1'), auth = randomBytes(16);
  return { pair, auth, row: { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, p256dh: pair.generateKeys('base64url'), auth: auth.toString('base64url') } };
}
// Stands in for the push services: status per device name, and everything they were sent.
function services(t, statuses = {}) {
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const status = statuses[url.split('/').pop()] ?? 201;
    if (status === 'down') throw Error('down');
    sent.push({ url, ...options });
    return new Response(null, { status });
  });
  t.mock.method(console, 'warn', () => {});
  t.after(off);
  return sent;
}
const table = (rows, deleted = []) => ({ from: () => ({ select: () => ({ eq: async (_, id) => ({ data: rows[id] ?? [] }) }), delete: () => ({ in: async (_, list) => { deleted.push(...list); return {}; } }) }) });

test('only real push services are ever called', () => {
  for (const good of ['https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://sg2p.notify.windows.com/w/?token=x']) assert.equal(pushAddress(good), true, good);
  for (const bad of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8080/x', 'https://fcm.googleapis.com.evil.com/x', 'https://evil.com/fcm.googleapis.com', 'https://evilpush.apple.com/x', 'https://a@fcm.googleapis.com/x', 'https://169.254.169.254/', 'https://localhost/', 'x', ''])
    assert.equal(pushAddress(bad), false, bad);
});
test('the phone can open what the server sends, and nobody else can read it', async (t) => {
  on();
  const sent = services(t), p = phone('a'), alert = alertFor({ title: 'Ride Confirmed!', body: 'Meet at Uppal', event: 'accepted', bookingId: 'b1', rideId: 'r1' });
  await sendToDevices(null, [p.row], alert);
  assert.equal(sent.length, 1);
  assert.ok(!Buffer.from(sent[0].body).includes('Uppal'));
  const opened = ece.decrypt(Buffer.from(sent[0].body), { version: 'aes128gcm', privateKey: p.pair, authSecret: p.auth });
  assert.deepEqual(JSON.parse(opened), { title: 'Ride Confirmed!', body: 'Meet at Uppal', event: 'accepted', booking: 'b1', tag: 'b1' });
  assert.equal(sent[0].headers.Urgency, 'high');
  assert.match(sent[0].headers.Authorization, /^vapid t=/);
});
test('lock screens never show support replies or staff alerts', () => {
  for (const event of ['support', 'admin']) assert.equal(alertFor({ title: 'x', body: 'Kiran was reported', event }).body, 'Open Ridezy to read it.');
});
test('old devices are removed, and one bad device does not stop the others', async (t) => {
  on();
  const sent = services(t, { gone: 410, lost: 404, busy: 500, dead: 'down' }), deleted = [];
  const devices = ['gone', 'lost', 'busy', 'dead', 'good'].map((n) => phone(n).row);
  devices.push({ ...phone('broken').row, p256dh: 'nonsense' });
  await sendToDevices(table({}, deleted), devices, { title: 'x', event: 'chat' });
  assert.ok(sent.some((s) => s.url.endsWith('good')));
  assert.deepEqual(deleted.map((e) => e.split('/').pop()).sort(), ['gone', 'lost']);
});
test('nothing is sent until the keys are set', async (t) => {
  off();
  const sent = services(t);
  assert.equal(pushReady(), false);
  assert.deepEqual(await pushKey({ context: {} }), { key: '' });
  await pushTo(table({ me: [phone('a').row] }), 'me', { title: 'x' });
  assert.equal(sent.length, 0);
  on();
  await pushTo(table({ me: [phone('a').row], you: [phone('b').row] }), 'me', { title: 'x' });
  assert.deepEqual(sent.map((s) => s.url.split('/').pop()), ['a']);
  assert.deepEqual(await pushKey({ context: {} }), { key: keys.publicKey });
});
test('every bell alert goes to devices, and a failure there never breaks the ride', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const s = setup(), { db } = s.as('host'), pushed = [];
  db.integrations.push = async (...args) => { pushed.push(args); throw Error('down'); };
  await notify(db, { userId: 'rider', title: 'New message from Asha', body: 'Open your trip chat to read it.', event: 'chat', bookingId: 'b1' });
  assert.equal(s.rows.Notification.length, 1);
  assert.deepEqual(pushed.map(([to, a]) => [to, a.event, a.booking]), [['rider', 'chat', 'b1']]);
});
test('a device is saved for, and forgotten by, only the person logged in', async () => {
  const calls = [], client = { rpc: async (name, args) => { calls.push([name, args.p_user]); return {}; },
    from: () => ({ delete: () => ({ eq: (a, x) => ({ eq: async (b, y) => { calls.push([a, x, b, y]); return {}; } }) }) }) };
  const context = { client, user: { id: 'me' } }, { row } = phone('a');
  assert.equal((await saveDevice({ data: { ...row, endpoint: 'https://evil.com/x' }, context })).ok, false);
  assert.equal((await saveDevice({ data: row, context })).ok, true);
  await forgetDevice({ data: row, context });
  assert.deepEqual(calls, [['ridezy_save_device', 'me'], ['endpoint', row.endpoint, 'user_id', 'me']]);
});

// Runs the real service worker with stand-in browser windows.
async function worker({ windows = [], agent = 'Chrome/140', data, click }) {
  const { readFileSync } = await import('node:fs'), vm = await import('node:vm');
  const handlers = {}, shown = [], opened = [], origin = 'https://ridezy.test';
  const pages = windows.map(([path, visibilityState]) => ({ url: origin + path, visibilityState, got: [], postMessage(m) { this.got.push(m); }, focus: async () => {} }));
  const self = { navigator: { userAgent: agent }, location: { origin }, addEventListener: (name, run) => { handlers[name] = run; },
    clients: { matchAll: async () => pages, openWindow: async (url) => opened.push(url) },
    registration: { showNotification: async (title, options) => shown.push({ title, ...options }) } };
  vm.runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), { self, URL, URLSearchParams });
  let work;
  const waitUntil = (p) => { work = p; };
  if (click) handlers.notificationclick({ waitUntil, notification: { tag: 'ridezy-x', data: click, close() {} } });
  else handlers.push({ waitUntil, data: { json: () => { if (!data) throw Error('empty'); return data; } } });
  await work;
  return { shown, opened, got: pages.map((p) => p.got.map((m) => m.kind)) };
}
test('a closed or hidden Ridezy shows the alert, an open one shows it in the page', async () => {
  const data = { title: 'Ride Confirmed!', body: 'Meet at Uppal', event: 'accepted', booking: 'b1', tag: 'b1' };
  const closed = await worker({ data });
  assert.deepEqual(closed.shown.map((n) => [n.title, n.body, n.tag, n.data.booking]), [['Ride Confirmed!', 'Meet at Uppal', 'ridezy-accepted-b1', 'b1']]);
  assert.equal((await worker({ data, windows: [['/find', 'hidden']] })).shown.length, 1);
  assert.equal((await worker({ data, windows: [['/', 'visible']] })).shown.length, 1); // The home page has no bell.
  assert.deepEqual(await worker({ data, windows: [['/trips', 'visible']] }), { shown: [], opened: [], got: [['refresh']] });
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1';
  assert.equal((await worker({ data, windows: [['/trips', 'visible']], agent: iphone })).shown.length, 1);
  assert.equal((await worker({ data: null })).shown[0].title, 'Ridezy');
});
test('tapping an alert opens what it is about', async () => {
  const open = async (click) => (await worker({ click })).opened[0];
  assert.equal(await open({ booking: 'b1', event: 'chat' }), '/trips?booking=b1&panel=chat');
  assert.equal(await open({ booking: '', event: 'admin' }), '/admin');
  assert.equal(await open({ booking: '', event: 'message' }), '/find#alerts');
  assert.deepEqual(await worker({ click: { booking: 'b1', event: 'chat' }, windows: [['/find', 'hidden']] }), { shown: [], opened: [], got: [['open-trip']] });
});
test('the app file is complete', async () => {
  const { readFileSync, existsSync } = await import('node:fs'), at = (path) => new URL('../public' + path, import.meta.url);
  const app = JSON.parse(readFileSync(at('/manifest.webmanifest'), 'utf8'));
  assert.equal(app.display, 'standalone');
  for (const { src, sizes } of app.icons) { assert.ok(existsSync(at(src)), src); assert.equal(readFileSync(at(src)).readUInt32BE(16), parseInt(sizes)); }
});
