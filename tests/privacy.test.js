import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, future } from './server-harness.js';

test('ride lists never carry an email address or a number plate', async () => {
  const s = setup();
  Object.assign(s.rows.Ride[0], { host_email: 'host@example.com', driver_id: 'host' });
  const rides = await s.call('listRides', 'rider', { trip_type: 'intercity', date: future });
  assert.equal(rides.length, 1);
  s.broadcast('other');
  Object.assign(s.rows.PillionRequest[0], { user_email: 'other@example.com' });
  const { items } = await s.call('listPillionRequests', 'rider');
  assert.equal(items.length, 1);
  assert.doesNotMatch(JSON.stringify([rides, items]), /@example\.com|TS09AB1234/);
});
