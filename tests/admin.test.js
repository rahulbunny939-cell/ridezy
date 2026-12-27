import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './server-harness.js';

const admin = (s, name, data = {}) => {
  const context = s.as('other');
  context.user.role = 'admin';
  return s.api[name]({ data, context });
};
const suspend = (s, user_id, reason = 'Unsafe driving') => admin(s, 'setSuspended', { user_id, reason });
const person = (s, id) => s.rows.User.find((u) => u.id === id);
async function booked(state = 'scheduled') {
  const s = setup();
  await s.request('rider');
  await s.call('respondToBooking', 'host', { booking_id: s.rows.Booking[0].id, action: 'accept' });
  s.rows.Booking[0].ride_status = state;
  s.rows.Notification.length = 0;
  return s;
}

test('suspending a host cancels their trips and tells the passenger', async () => {
  const s = await booked();
  assert.equal((await suspend(s, 'host')).ok, true);
  assert.ok(person(s, 'host').suspended_at);
  assert.equal(person(s, 'host').suspended_reason, 'Unsafe driving');
  assert.deepEqual([s.rows.Booking[0].status, s.rows.Booking[0].cancelled_by, s.rows.Ride[0].status], ['declined', 'driver', 'closed']);
  assert.deepEqual(s.rows.Notification.map((n) => [n.user_id, n.event]), [['rider', 'cancelled']]);
});
test('suspending a passenger gives the seat back and withdraws open requests', async () => {
  const s = await booked();
  s.broadcast('rider');
  await suspend(s, 'rider');
  assert.equal(s.rows.Ride[0].seats_available, 3);
  assert.equal(s.rows.Ride[0].status, 'active');
  assert.equal(s.rows.PillionRequest[0].status, 'closed');
});
test('a running ride is ended so the other person can still settle it', async () => {
  const s = await booked('in_progress');
  await suspend(s, 'host');
  const [b] = s.rows.Booking;
  assert.equal(b.status, 'accepted');
  assert.equal(b.ride_status, 'completed');
  assert.ok(b.completed_at);
  assert.equal(s.rows.Ride[0].paused, true);
  await s.call('pickupAction', 'rider', { id: b.id, action: 'cash' });
  assert.equal(b.payment_status, 'reported_paid');
});
test('only admins can suspend, and staff cannot be suspended', async () => {
  const s = setup();
  assert.equal((await s.call('setSuspended', 'rider', { user_id: 'host', reason: 'x y z' })).reason, 'forbidden');
  person(s, 'host').role = 'moderator';
  assert.equal((await suspend(s, 'host')).reason, 'staff');
  assert.equal(person(s, 'host').suspended_at, undefined);
});
test('restoring clears the suspension but not the cancelled trips', async () => {
  const s = await booked();
  await suspend(s, 'host');
  assert.equal((await suspend(s, 'host', null)).ok, true);
  assert.deepEqual([person(s, 'host').suspended_at, person(s, 'host').suspended_reason], [null, null]);
  assert.equal(s.rows.Booking[0].status, 'declined');
});
test('a suspended person cannot verify the same number on a new account', async () => {
  const s = setup();
  await suspend(s, 'host');
  s.rows.Profile.find((p) => p.user_id === 'rider').phone = '9000000000';
  const context = s.as('rider');
  context.user.email = 'rider@example.com';
  assert.match((await s.api.whatsappCheck({ data: {}, context })).error, /can't be used/);
});
test('the people list needs an admin and passes the search on', async () => {
  const s = setup(), calls = [];
  assert.deepEqual(await s.call('findPeople', 'rider', { query: '', page: 0 }), { items: [], total: 0 });
  const context = s.as('other');
  context.user.role = 'admin';
  context.client.rpc = async (name, args) => { calls.push(args); return { data: [{ total: 1240, id: 'a', name: 'Asha' }] }; };
  assert.deepEqual(await s.api.findPeople({ data: { query: 'asha', page: 2 }, context }), { items: [{ total: 1240, id: 'a', name: 'Asha' }], total: 1240 });
  assert.deepEqual(calls, [{ p_query: 'asha', p_limit: 30, p_offset: 60 }]);
});
test('ID checks say who is waiting and give both photos', async () => {
  const s = setup(), p = s.rows.Profile.find((p) => p.user_id === 'rider');
  Object.assign(p, { verification_status: 'pending_review', submitted_at: '2026-12-01T00:00:00Z', office_name: 'Mindspace',
    pending_documents: { tier: 2, kind: 'Passport', document: 'rider/verification/a.jpg', selfie: 'rider/verification/b.jpg' } });
  const { items } = await admin(s, 'listWaiting');
  assert.deepEqual([items[0].kind, items[0].since, items[0].office], ['id', p.submitted_at, 'Mindspace']);
  assert.ok(!JSON.stringify(items).includes('.jpg'), 'the list itself holds no photo links');
  assert.equal((await admin(s, 'idPhotos', { profile_id: p.id })).links.length, 2);
});
