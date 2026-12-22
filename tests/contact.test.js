import test from 'node:test';
import assert from 'node:assert/strict';
import { contact } from '../src/lib/contact.server.js';

const now = Date.parse('2027-01-01T10:00:00Z');
const ids = { rideId: 'ride', bookingId: 'seat' };
const secrets = { EXOTEL_SID:'sid', EXOTEL_TOKEN:'token', RIDEZY_MASKED_NUMBER:'virtual' };
function setup() {
  const ride = { created_by_id:'host', date:'2027-01-01', departure_time:'15:30' };
  const booking = { id:'seat', ride_id:'ride', created_by_id:'rider', status:'accepted' };
  const host = { user_id:'host', phone:'9000000000', mobile_verified:true };
  const rider = { user_id:'rider', phone:'8000000000', mobile_verified:true };
  const user = { id:'host' };
  const db = { entities:{
    Booking:{ get:async()=>booking, update:async(_,patch)=>Object.assign(booking,patch) },
    Ride:{ get:async()=>ride }, Profile:{ filter:async()=>[host,rider] }
  }};
  return {user, ride, booking, rider, host, run:(action='dial', env={})=>contact({db,user},ids,action,env,now)};
}
test('default private, peer-specific consent, dial-only number, revocation and Women-Only override', async () => {
  const {run, rider, ride, user, host} = setup();
  host.share_direct_calls = true;
  assert.deepEqual(await run(), {mode:'private'});
  rider.share_direct_calls = true;
  assert.deepEqual(await run('options'), {mode:'direct'});
  assert.deepEqual(await run(), {mode:'direct', number:'+918000000000'});
  rider.share_direct_calls = false;
  assert.deepEqual(await run(), {mode:'private'});
  user.id = 'rider';
  assert.equal((await run()).number,'+919000000000');
  ride.women_only = true;
  assert.deepEqual(await run(), {mode:'private'});
  ride.women_only = false;
  host.mobile_verified = false;
  assert.deepEqual(await run(), {mode:'private'});
});
test('rejects pending, cancelled, mismatched and outsider access', async () => {
  const { run, user, booking, rider } = setup();
  rider.share_direct_calls = true;
  for (const status of ['pending','cancelled','rejected']) {
    booking.status = status;
    assert.deepEqual(await run(), {mode:'unavailable'});
    assert.deepEqual(await run('bridge',secrets), {mode:'unavailable'});
  }
  booking.status = 'accepted';
  booking.ride_id = 'other';
  assert.deepEqual(await run(), {mode:'unavailable'});
  booking.ride_id = 'ride';
  user.id = 'other';
  assert.deepEqual(await run(), {mode:'unavailable'});
});
test('bridge masks both numbers, caps duration, respects completion and cooldown', async t => {
  const {run, booking, ride} = setup();
  ride.women_only = true;
  const requests = [];
  t.mock.method(globalThis,'fetch',async (_,opts)=>{ requests.push(opts.body); return {ok:true}; });
  assert.deepEqual(await run('dial',secrets), {mode:'masked'});
  assert.deepEqual(await run('bridge',secrets), {mode:'started'});
  assert.equal(requests[0].get('TimeLimit'),'180');
  assert.equal(requests[0].get('CallerId'),'virtual');
  assert.deepEqual(await run('bridge',secrets), {mode:'wait'});
  booking.last_bridge_at = null;
  booking.completed_at = new Date(now-29*60000).toISOString();
  await run('bridge',secrets);
  assert.equal(requests[1].get('TimeLimit'),'60');
  booking.completed_at = new Date(now-30*60000).toISOString();
  assert.deepEqual(await run('bridge',secrets), {mode:'expired'});
  assert.equal(requests.length,2);
});
