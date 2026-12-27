import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './server-harness.js';
import { withinLimit } from '../src/lib/rate-limit.server.js';
import { upiLink } from '../src/lib/upi.js';

const respond = (s, b, action = 'accept') => s.call('respondToBooking', 'host', { booking_id: b.id, action });
const erase = (s, id = 'rider') => s.call('deleteAccount', id);

test('a UPI link needs a real ID and an amount', () => {
  assert.equal(upiLink(' asha.rao@okaxis ', 'Asha & Co', 75), 'upi://pay?pa=asha.rao@okaxis&pn=Asha%20%26%20Co&am=75.00&cu=INR');
  for (const id of ['', undefined, 'asha', '@upi', 'asha@upi&am=1', 'a b@upi']) assert.equal(upiLink(id, 'Asha', 75), '');
  for (const total of [0, -5, NaN, undefined]) assert.equal(upiLink('asha@upi', 'Asha', total), '');
});

test('two requests accepted together cannot share the last seat', async () => {
  const s = setup();
  await s.request('rider'); await s.request('other');
  Object.assign(s.rows.Ride[0], { seats_total: 1, seats_available: 1 });
  const results = await Promise.all(s.rows.Booking.map((b) => respond(s, b)));
  assert.deepEqual(results.map((r) => r.reason ?? 'ok').sort(), ['full', 'ok']);
  assert.equal(s.rows.Booking.filter((b) => b.status === 'accepted').length, 1);
  assert.equal(s.rows.Ride[0].seats_available, 0);
  assert.equal(s.rows.Ride[0].status, 'full');
});
test('a seat comes back once, however often it is cancelled', async () => {
  const s = setup();
  await s.request('rider');
  const [b] = s.rows.Booking;
  await respond(s, b);
  assert.equal(s.rows.Ride[0].seats_available, 2);
  await Promise.all(['rider', 'host'].map((id) => s.call('cancelBooking', id, { booking_id: b.id })));
  assert.equal(s.rows.Ride[0].seats_available, 3);
});
test('an accepted request can no longer be declined', async () => {
  const s = setup();
  await s.request('rider');
  const [b] = s.rows.Booking;
  await respond(s, b);
  assert.equal((await respond(s, b, 'decline')).ok, false);
  assert.equal(b.status, 'accepted');
});
test('a missed pickup gives the seat back', async () => {
  const s = setup();
  await s.request('rider');
  const [b] = s.rows.Booking;
  await respond(s, b);
  for (const action of ['heading', 'absent']) await s.call('pickupAction', 'host', { id: b.id, action });
  assert.equal(b.no_show, true);
  assert.equal(s.rows.Ride[0].seats_available, 3);
});
test('a host cannot free up seats that are taken', async () => {
  const s = setup();
  await s.request('rider');
  await respond(s, s.rows.Booking[0]);
  await s.call('updateRide', 'host', { ride_id: 'ride', seats_available: 3 });
  assert.equal(s.rows.Ride[0].seats_available, 2);
});

test('deleting an account cancels its trips and removes every file and the login', async () => {
  const s = setup();
  await s.request('rider');
  await respond(s, s.rows.Booking[0]);
  s.files.push('rider/face.jpg', 'other/face.jpg', ...Array.from({ length: 130 }, (_, n) => `rider/verification/${n}.jpg`));
  s.rows.Notification.length = 0;
  assert.equal((await erase(s)).ok, true);
  assert.equal(s.rows.Booking[0].status, 'declined');
  assert.equal(s.rows.Ride[0].seats_available, 3);
  assert.deepEqual(s.rows.Notification.map((n) => [n.user_id, n.event]), [['host', 'cancelled']]);
  assert.deepEqual(s.files, ['other/face.jpg']);
  assert.deepEqual(s.erased, ['ridezy_erase_user:rider', 'login:rider']);
});
test('a host who deletes their account closes their rides', async () => {
  const s = setup();
  await s.request('rider');
  assert.equal((await erase(s, 'host')).ok, true);
  assert.equal(s.rows.Ride[0].status, 'closed');
  assert.equal(s.rows.Booking[0].status, 'declined');
  assert.ok(s.rows.Notification.some((n) => n.user_id === 'rider' && n.event === 'cancelled'));
});
test('an account stays while a ride is running or unpaid', async () => {
  for (const [state, paid, ok] of [['in_progress', 'unpaid', false], ['completed', 'unpaid', false], ['completed', 'disputed', false], ['completed', 'paid', true]]) {
    const s = setup();
    await s.request('rider');
    Object.assign(s.rows.Booking[0], { status: 'accepted', ride_status: state, payment_status: paid });
    s.files.push('rider/face.jpg');
    assert.equal((await erase(s)).ok, ok, state + paid);
    assert.equal(s.erased.length, ok ? 2 : 0);
    assert.equal(s.files.length, ok ? 0 : 1);
  }
});
test('staff accounts cannot delete themselves', async () => {
  const s = setup(), context = s.as('rider');
  context.user.role = 'admin';
  assert.equal((await s.api.deleteAccount({ data: {}, context })).reason, 'staff');
  assert.equal(s.erased.length, 0);
});

test('the search limit counts per visitor and never stores the address', async () => {
  const keys = [];
  const client = { rpc: async (name, args) => { keys.push(args.p_key); return { data: keys.filter((k) => k === args.p_key).length <= args.p_limit }; } };
  const search = (ip) => withinLimit(client, 'search', ip, 2, 60);
  assert.deepEqual([await search('1.2.3.4'), await search('1.2.3.4'), await search('1.2.3.4'), await search('5.6.7.8')], [true, true, false, true]);
  assert.ok(!keys.join().includes('1.2.3.4'));
  await search('2001:db8:1:2::1'); await search('2001:db8:1:2::9');
  assert.equal(keys.at(-1), keys.at(-2));
});
test('search keeps working when the counter does not', async () => {
  assert.equal(await withinLimit({ rpc: async () => ({ error: { code: 'x' } }) }, 'search', '1.2.3.4', 2, 60), true);
});
