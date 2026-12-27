import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './server-harness.js';

const profile = (s, id) => s.rows.Profile.find((p) => p.user_id === id);
const act = (s, id, action) => s.call('pickupAction', id, { id: s.rows.Booking[0].id, action });
async function accepted() {
  const s = setup();
  await s.request('rider');
  assert.equal((await s.call('respondToBooking', 'host', { booking_id: s.rows.Booking[0].id, action: 'accept' })).ok, true);
  return s;
}
async function completed() {
  const s = await accepted();
  for (const step of ['heading', 'board', 'complete']) await act(s, 'host', step);
  return s;
}
const rate = (s, id, role, stars) => s.call('submitRating', id, { booking_id: s.rows.Booking[0].id, role, stars });

test('rides are counted when they finish, not when they are accepted', async () => {
  const s = await accepted();
  assert.equal(profile(s, 'host').completed_rides, undefined);
  for (const step of ['heading', 'board', 'complete']) await act(s, 'host', step);
  assert.equal(profile(s, 'host').completed_rides, 1);
  assert.equal(profile(s, 'rider').completed_rides, 1);
  assert.equal(s.rows.Ride[0].driver_completed_rides, 1);
  await assert.rejects(act(s, 'host', 'complete'));
  assert.equal(profile(s, 'host').completed_rides, 1);
});
test('a cancelled ride is never counted', async () => {
  const s = await accepted();
  assert.equal((await s.call('cancelBooking', 'rider', { booking_id: s.rows.Booking[0].id })).ok, true);
  assert.equal(profile(s, 'rider').completed_rides, undefined);
  assert.equal(profile(s, 'rider').cancellations, 1);
});
test('stars change the rating of the person who was rated', async () => {
  const s = await completed();
  s.rows.Booking.push({ id: 'old', driver_id: 'host', created_by_id: 'other', status: 'accepted', rider_rating: 5 });
  assert.equal((await rate(s, 'rider', 'rider', 4)).ok, true);
  assert.equal(profile(s, 'host').rating, 4.5);
  assert.equal(s.rows.Ride[0].driver_rating, 4.5);
  assert.equal((await rate(s, 'host', 'host', 3)).ok, true);
  assert.equal(profile(s, 'rider').rating, 3);
  assert.equal(profile(s, 'host').rating, 4.5);
});
test('a ride can be rated once, after it finishes, by the people on it', async () => {
  const early = await accepted();
  assert.equal((await rate(early, 'rider', 'rider', 1)).reason, 'not_completed');
  const s = await completed();
  assert.equal((await rate(s, 'other', 'rider', 1)).reason, 'forbidden');
  assert.equal((await rate(s, 'rider', 'rider', 5)).ok, true);
  assert.equal((await rate(s, 'rider', 'rider', 1)).reason, 'rated');
  assert.equal(profile(s, 'host').rating, 5);
});
test('a ride cannot be cancelled once the passenger is on board', async () => {
  const s = await accepted();
  await act(s, 'host', 'heading');
  await act(s, 'host', 'board');
  for (const id of ['rider', 'host']) assert.equal((await s.call('cancelBooking', id, { booking_id: s.rows.Booking[0].id })).reason, 'in_progress');
  assert.equal(s.rows.Booking[0].status, 'accepted');
});
test('a request for a day that has passed cannot be accepted', async () => {
  const s = setup();
  await s.request('rider');
  s.rows.Ride[0].date = '2020-01-01';
  assert.equal((await s.call('respondToBooking', 'host', { booking_id: s.rows.Booking[0].id, action: 'accept' })).reason, 'closed');
  assert.equal((await s.call('respondToBooking', 'host', { booking_id: s.rows.Booking[0].id, action: 'decline' })).ok, true);
});
test('only one host gets a passenger who asked several', async () => {
  const s = setup(), request_id = s.broadcast('rider');
  s.rows.Ride.push({ ...s.rows.Ride[0], id: 'ride2', created_by_id: 'other' });
  const results = await Promise.all(['host', 'other'].map((id) => s.call('acceptPillionRequest', id, { request_id })));
  assert.deepEqual(results.map((r) => r.ok).sort(), [false, true]);
  assert.equal(s.rows.Booking.length, 1);
  assert.equal(s.rows.Ride.length, 3);
});
test('a request opens again if the booking could not be made', async () => {
  const s = setup(), request_id = s.broadcast('rider');
  const context = { ...s.as('host'), createMatchedBooking: async () => { throw Error('offline'); } };
  await assert.rejects(s.api.acceptPillionRequest({ data: { request_id }, context }));
  assert.equal(s.rows.PillionRequest[0].status, 'open');
  assert.equal((await s.call('acceptPillionRequest', 'host', { request_id })).ok, true);
});
test('a ride cannot be moved to a time that has passed', async () => {
  const s = setup();
  assert.equal((await s.call('updateRide', 'host', { ride_id: 'ride', departure_time: '10:15' })).ok, true);
  assert.equal(s.rows.Ride[0].departure_time, '10:15');
  s.rows.Ride[0].date = '2020-01-01';
  assert.equal((await s.call('updateRide', 'host', { ride_id: 'ride', departure_time: '11:00' })).reason, 'past');
});
