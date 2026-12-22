import test from 'node:test';
import assert from 'node:assert/strict';
import { guestRides } from '../src/lib/guest-rides.js';

const ride = { id:'a', status:'active', seats_available:2, vehicle_type:'Car', price_per_seat:75,
  date:'2027-01-02', departure_time:'09:00', from_location:'Central', to_location:'Market',
  number_plate:'private', created_by_id:'private', start_lat:17, route_landmarks:'Park' };
const search = {from:'park', to:'MARKET'};
const now = new Date('2027-01-02T02:00:00Z');
test('guest results contain only booking previews', () => {
  assert.deepEqual(guestRides([ride], search, now), [{id:'a',time:'09:00',vehicle:'Car',price:75,seats:2}]);
});
test('guest results exclude restricted, unavailable, expired and unrelated rides', () => {
  const hidden = [{office_only:true},{women_only:true},{paused:true},{status:'closed'},
    {seats_available:0},{departure_time:'07:00'},{to_location:'Station'}];
  assert.deepEqual(guestRides(hidden.map(p=>({...ride,...p})),search,now), []);
});
