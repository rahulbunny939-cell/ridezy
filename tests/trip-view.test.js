import test from 'node:test';
import assert from 'node:assert/strict';
import { hostTrip, riderTrip, sortTrips, tripDay } from '../src/lib/trip-view.js';

const now = new Date('2026-12-28T03:00:00Z'); // 8:30 am in India
const b = (x) => ({ driver_name: 'Arjun Kumar', rider_name: 'Sana Khan', status: 'accepted', ride_status: 'scheduled', date: '2026-12-28', departure_time: '09:00', price_per_seat: 49, ...x });
const done = (x) => b({ ride_status: 'completed', completed_at: '2026-12-28T02:00:00Z', ...x });
const rider = (x) => riderTrip(b(x), now);
const host = (requests, x) => hostTrip({ date: '2026-12-28', status: 'active', available_seats: 2, ...x }, requests, now);

test('a rider sees one clear status at every step', () => {
  assert.equal(rider({ status: 'pending' }).title, 'Waiting for Arjun');
  assert.equal(rider({ status: 'pending', date: '2026-12-27' }).when, 'off');
  assert.equal(rider({}).status, 'Confirmed');
  assert.equal(rider({ departure_time: '08:00' }).status, 'Waiting for host');
  assert.equal(rider({ date: '2026-12-27' }).status, 'Not started');
  const live = { heading: true, eta_minutes: 6, host_live_at: '2026-12-28T02:59:50Z' };
  assert.equal(rider(live).title, 'Arjun is 6 min away');
  assert.equal(rider({ ...live, eta_minutes: 0 }).title, 'Arjun is less than 1 min away');
  assert.equal(rider({ ...live, host_live_at: '2026-12-28T02:50:00Z' }).title, 'Arjun was last seen 6 min away');
  assert.equal(rider({ heading: true }).title, 'Arjun is on the way');
  assert.equal(rider({ status: 'declined' }).status, 'Declined');
  assert.equal(rider({ status: 'declined', cancelled_by: 'rider' }).title, 'You cancelled this ride');
});
test('paying is offered only while it can still be recorded', () => {
  const pay = riderTrip(done({ late_fee: 10 }), now);
  assert.deepEqual([pay.title, pay.pay, pay.need], ['Pay Arjun ₹59', true, true]);
  assert.equal(riderTrip(done({ payment_status: 'reported_paid' }), now).pay, undefined);
  assert.equal(riderTrip(done({ completed_at: '2026-12-26T02:00:00Z' }), now).pay, false);
  assert.equal(riderTrip(done({ payment_status: 'paid' }), now).step, 3);
});
test('a host sees requests first, then the next thing to do', () => {
  const asks = b({ status: 'pending', rider_name: 'Kavya Iyer' });
  assert.deepEqual([host([asks, b()]).title, host([asks, b()]).need], ['Kavya wants a seat', true]);
  assert.equal(host([asks, asks]).title, '2 people want a seat');
  assert.equal(host([b()]).title, 'Pick up Sana');
  assert.equal(host([b({ heading: true })]).status, 'On your way');
  assert.equal(host([b({ ride_status: 'in_progress' })]).pos, 1);
  assert.equal(host([done({ payment_status: 'reported_paid' })]).title, 'Did Sana pay ₹49?');
  assert.equal(host([done(), done()]).title, 'Waiting for ₹98');
  assert.equal(host([done({ payment_status: 'paid' })]).when, 'done');
  assert.equal(host([]).status, '2 seats free');
  assert.equal(host([asks], { date: '2026-12-27' }).need, false);
  assert.equal(host([], { status: 'closed' }).when, 'off');
});
test('trips that need this person come before the rest', () => {
  const t = (id, date, x = {}) => ({ id, date, time: '09:00', view: { when: 'up', ...x } });
  const list = [t('past', '2026-12-20'), t('next', '2026-12-30'), t('pay', '2026-12-27', { need: true }), t('soon', '2026-12-29'), t('today', '2026-12-28'), t('newer', '2026-12-26')];
  assert.deepEqual(sortTrips(list, now).map((x) => x.id), ['today', 'pay', 'soon', 'next', 'newer', 'past']);
  assert.equal(tripDay('2026-12-28', now), 'Today');
  assert.equal(tripDay('2026-12-27', now), 'Yesterday');
});
