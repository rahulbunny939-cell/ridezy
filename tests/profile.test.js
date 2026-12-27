import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './server-harness.js';
import { verifyStep } from '../src/lib/trust.js';

const profile = (s, id) => s.rows.Profile.find((p) => p.user_id === id);
const save = (s, id, data) => s.call('saveProfile', id, data);
const uuid = '0b8f7f0e-1c2d-4e3f-8a9b-0c1d2e3f4a5b';

test('saving one part of Profile leaves the rest alone', async () => {
  const s = setup();
  Object.assign(profile(s, 'host'), { upi_id: 'host@upi', office_name: 'Mindspace', emergency_contact_number: '9111111111' });
  const { profile: saved } = await save(s, 'host', { email_alerts: true });
  assert.equal(saved.email_alerts, true);
  assert.deepEqual([saved.name, saved.phone, saved.upi_id, saved.office_name, saved.emergency_contact_number, saved.mobile_verified],
    ['host', '9000000000', 'host@upi', 'Mindspace', '9111111111', true]);
  assert.equal(profile(s, 'rider').email_alerts, false);
});
test('a new number needs verifying again and turns direct calls off', async () => {
  const s = setup();
  profile(s, 'rider').share_direct_calls = true;
  await save(s, 'rider', { phone: '8000000000' });
  assert.equal(profile(s, 'rider').mobile_verified, true);
  await save(s, 'rider', { phone: '8111111111', share_direct_calls: true });
  assert.equal(profile(s, 'rider').mobile_verified, false);
  assert.equal(profile(s, 'rider').share_direct_calls, false);
});
test('a gender checked against an ID cannot be changed', async () => {
  const s = setup();
  Object.assign(profile(s, 'rider'), { gender: 'female', gender_verified: true });
  await save(s, 'rider', { gender: 'male' });
  assert.equal(profile(s, 'rider').gender, 'female');
});
test('a name cannot change once an ID is sent in or approved', async () => {
  const s = setup(), p = profile(s, 'rider');
  await save(s, 'rider', { name: 'Someone Else', office_name: 'Mindspace' });
  assert.deepEqual([p.name, p.office_name], ['rider', 'Mindspace']);
  Object.assign(p, { person_verified: false, pending_documents: { tier: 2 } });
  await save(s, 'rider', { name: 'Someone Else' });
  assert.equal(p.name, 'rider');
  p.pending_documents = null; // Turned down, perhaps because the name was wrong.
  await save(s, 'rider', { name: 'Asha Rao' });
  assert.equal(p.name, 'Asha Rao');
});
test('a new name shows on the rides someone offers', async () => {
  const s = setup();
  profile(s, 'host').person_verified = false;
  await save(s, 'host', { name: 'Asha Rao' });
  assert.equal(s.rows.Ride[0].driver_name, 'Asha Rao');
  assert.equal(s.rows.Ride[0].driver_verified, true);
});
test("nobody can use a photo from another person's folder", async () => {
  const s = setup();
  for (const path of [`host/${uuid}`, `rider/../host/${uuid}`, `rider/verification/${uuid}.jpg`])
    await assert.rejects(save(s, 'rider', { photo_uri: path }));
  await save(s, 'rider', { photo_uri: `rider/${uuid}.jpg` });
  assert.equal(profile(s, 'rider').photo_uri, `rider/${uuid}.jpg`);
});
test('km shared counts finished rides, and only the part ridden', async () => {
  const s = setup();
  s.rows.Ride[0].route_distance_km = 40;
  const trip = { status: 'accepted', ride_status: 'completed', ride_id: 'ride', created_by_id: 'rider', driver_id: 'host' };
  s.rows.Booking = [{ ...trip, segment_metres: 12000 }, trip, { ...trip, ride_status: 'scheduled' }, { ...trip, status: 'cancelled' }];
  for (const id of ['rider', 'host']) assert.equal((await s.call('getProfile', id)).stats.sharedKm, 52);
  assert.equal((await s.call('getProfile', 'other')).stats.sharedKm, 0);
});
test('verification moves one stop at a time', () => {
  const host = { ...profile(setup(), 'host') };
  assert.equal(verifyStep(null), 0);
  assert.equal(verifyStep(host), 3);
  assert.equal(verifyStep({ ...host, approved_expiry: '2020-01-01' }), 2);
  assert.equal(verifyStep({ ...host, person_verified: false }), 1);
  assert.equal(verifyStep({ ...host, mobile_verified: false }), 0);
});
test('only people on a confirmed ride see each other, and only until it ends', async () => {
  const s = setup();
  for (const id of ['host', 'rider', 'other']) profile(s, id).photo_uri = `${id}/${uuid}.jpg`;
  const sees = async (id) => Object.keys((await s.call('getRiderPhotos', id)).photos);
  await s.request('rider');
  const booking = s.rows.Booking[0];
  assert.deepEqual([await sees('rider'), await sees('host')], [[], []]);
  await s.call('respondToBooking', 'host', { booking_id: booking.id, action: 'accept' });
  assert.deepEqual([await sees('rider'), await sees('host'), await sees('other')], [['host'], ['rider'], []]);

  for (const change of [{ status: 'cancelled' }, { ride_status: 'completed' }, { date: '2020-01-01' }]) {
    const before = { ...booking };
    Object.assign(booking, change);
    assert.deepEqual([await sees('rider'), await sees('host')], [[], []], JSON.stringify(change));
    Object.assign(booking, before);
  }
  // A ride that runs past midnight is still going.
  Object.assign(booking, { date: '2020-01-01', ride_status: 'in_progress' });
  assert.deepEqual(await sees('rider'), ['host']);
  await s.block('rider', 'host');
  assert.deepEqual([await sees('rider'), await sees('host')], [[], []]);
});
test('a private document is never shown as a photo', async () => {
  const s = setup();
  profile(s, 'host').photo_uri = `other/verification/${uuid}.jpg`;
  s.rows.Booking = [{ status: 'accepted', ride_status: 'in_progress', created_by_id: 'rider', driver_id: 'host' }];
  assert.deepEqual((await s.call('getRiderPhotos', 'rider')).photos, {});
});
test('changing or removing a photo deletes the old one', async () => {
  const s = setup(), next = uuid.replace('0b', '1c');
  await save(s, 'rider', { photo_uri: `rider/${uuid}.jpg` });
  await save(s, 'rider', { name: 'Asha' });
  assert.deepEqual(s.removed, []);
  await save(s, 'rider', { photo_uri: `rider/${next}.jpg` });
  await save(s, 'rider', { photo_uri: '' });
  assert.deepEqual(s.removed, [`rider/${uuid}.jpg`, `rider/${next}.jpg`]);
  assert.equal(profile(s, 'rider').photo_uri, '');
});
