import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './server-harness.js';
import { notifyMatchingAlerts } from '../src/lib/ride-events.server.js';

const directions = [['host','rider'],['rider','host']];

test('without a block, both booking routes work', async () => {
  const s = setup();
  assert.equal((await s.request('rider')).status,'created');
  assert.equal((await s.call('respondToBooking','host',{booking_id:s.rows.Booking[0].id,action:'accept'})).ok,true);
  assert.equal((await s.call('acceptPillionRequest','host',{request_id:s.broadcast('other')})).ok,true);
  assert.equal(s.rows.Booking.filter(b=>b.status==='accepted').length,2);
});
test('a report without the block box changes nothing', async () => {
  const s = setup();
  await s.call('submitReport','host',{reported_user_id:'rider',blocked:false});
  assert.equal((await s.request('rider')).status,'created');
});
for (const [by,who] of directions) {
  test(`${by} blocks ${who}: no seat request, others unaffected`, async () => {
    const s = setup();
    await s.block(by,who);
    assert.equal((await s.request('rider')).status,'closed');
    assert.equal(s.rows.Booking.length,0);
    assert.equal(s.rows.Notification.length,0);
    assert.equal((await s.request('other')).status,'created');
  });
  test(`${by} blocks ${who}: an earlier request can be declined but not accepted`, async () => {
    const s = setup();
    await s.request('rider');
    const [booking] = s.rows.Booking;
    await s.block(by,who);
    const answer = action => s.call('respondToBooking','host',{booking_id:booking.id,action});
    assert.deepEqual(await answer('accept'),{ok:false,reason:'unavailable'});
    assert.equal(booking.status,'pending');
    assert.equal(s.rows.Ride[0].seats_available,3);
    assert.equal((await answer('decline')).ok,true);
  });
  test(`${by} blocks ${who}: a passenger broadcast cannot be accepted`, async () => {
    const s = setup();
    const request_id = s.broadcast('rider');
    await s.block(by,who);
    assert.deepEqual(await s.call('acceptPillionRequest','host',{request_id}),{ok:false,reason:'closed'});
    assert.equal(s.rows.Booking.length,0);
    assert.equal(s.rows.Ride.length,1);
  });
  test(`${by} blocks ${who}: hidden from each other's lists and alerts`, async () => {
    const s = setup();
    s.broadcast('rider'); s.broadcast('other');
    s.rows.RideAlert.push(...['rider','other'].map(id=>({id,user_id:id,from_location:'Alpha',to_location:'Beta'})));
    await s.block(by,who);
    const rides = id => s.call('listRides',id,{trip_type:'intercity'});
    assert.equal((await rides('rider')).length,0);
    assert.equal((await rides('other')).length,1);
    assert.equal((await rides('host')).length,1);
    assert.deepEqual((await s.call('listPillionRequests','host')).items.map(r=>r.user_id),['other']);
    assert.deepEqual((await s.call('listPillionsAlongRoute','host',{ride_id:'ride'})).matches.map(r=>r.user_id),['other']);
    await notifyMatchingAlerts(s.as('host').db,s.rows.Ride[0]);
    assert.deepEqual(s.rows.Notification.map(n=>n.user_id),['other']);
  });
}
test('the list shows only people you blocked, once each, without report details', async () => {
  const s = setup();
  for (let i=0;i<2;i++)
    await s.call('submitReport','host',{reported_user_id:'rider',reported_name:'Meera',reason:'private',blocked:true});
  await s.call('submitReport','host',{reported_user_id:'other',blocked:false});
  await s.block('other','host');
  assert.deepEqual((await s.call('listBlockedPeople','host')).items,[{user_id:'rider',name:'Meera'}]);
  assert.deepEqual((await s.call('listBlockedPeople','rider')).items,[]);
});
test('unblocking lifts every block you made on that person and keeps the reports', async () => {
  const s = setup();
  await s.block('host','rider'); await s.block('host','rider'); await s.block('host','other');
  await s.call('unblockUser','host',{user_id:'rider'});
  assert.equal((await s.request('rider')).status,'created');
  assert.equal((await s.request('other')).status,'closed');
  assert.equal(s.rows.Report.length,3);
  assert.deepEqual((await s.call('listBlockedPeople','host')).items.map(p=>p.user_id),['other']);
});
test('you cannot lift a block someone else made', async () => {
  const s = setup();
  await s.block('host','rider'); await s.block('rider','host');
  await s.call('unblockUser','rider',{user_id:'host'});
  assert.equal((await s.request('rider')).status,'closed');
  await s.call('unblockUser','host',{user_id:'rider'});
  assert.equal((await s.request('rider')).status,'created');
});
test('a failed block lookup stops the booking', async () => {
  const s = setup();
  const context = s.as('rider');
  context.db.entities.Report.filter = async () => { throw Error('offline'); };
  await assert.rejects(s.api.requestSeat({data:{ride_id:'ride',pickup_junction:'Alpha'},context}),/offline/);
  assert.equal(s.rows.Booking.length,0);
});
