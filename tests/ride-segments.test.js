import test from 'node:test';
import assert from 'node:assert/strict';
import {orderedStops, segmentQuote, matchStops} from '../src/lib/ride-segments.js';
import {guestRides} from '../src/lib/guest-rides.js';

const route = {geometry:[[0,0],[0.1,0],[0.1,0.1],[0.1,0.2]],distance_m:30000};
const mid = [{label:'C',lat:0.1,lng:0.1},{label:'B',lat:0,lng:0.1}];
const ride = {route_stops:orderedStops(route,'A','D',mid),seats_total:1,
  price_per_seat:90,maximum_fare:95,minimum_fare:60};

test('project and order stops along bends, reject duplicates and detours',()=>{
  assert.deepEqual(ride.route_stops.map(s=>[s.label,s.metres]),[['A',0],['B',10000],['C',20000],['D',30000]]);
  assert.equal(orderedStops(route,'A','D',[mid[0],mid[0]]),null);
  assert.equal(orderedStops(route,'A','D',[{label:'X',lat:0.2,lng:0}]),null);
});
test('partial and full seat fares, invalid and reverse selections',()=>{
  assert.equal(segmentQuote(ride,0,3).price,90);
  assert.equal(segmentQuote(ride,1,3).price,60);
  assert.equal(segmentQuote(ride,1,2).price,30);
  assert.equal(segmentQuote(ride,1,2).minimum,20);
  for (const [a,b] of [[-1,1],[2,1],[0,0],[1,4],[0.5,2],[0,'2']]) assert.equal(segmentQuote(ride,a,b),null);
  assert.equal(matchStops(ride,'C','B'),null);
});
test('adjacent sections reuse capacity and overlapping trips cannot overbook',()=>{
  const partial = {...ride,leg_used:[1,0,0]};
  assert.equal(segmentQuote(partial,0,2).seats,0);
  assert.equal(segmentQuote(partial,1,3).seats,1);
  assert.equal(matchStops({...ride,seats_total:3,leg_used:[0,2,1]},'A','D').seats,1);
});
test('rounding adjacent fares never increases the full seat cap',()=>{
  for(let price=1;price<=150;price++){
    const r={...ride,price_per_seat:price};
    const total=[0,1,2].reduce((sum,i)=>sum+segmentQuote(r,i,i+1).price,0);
    assert.ok(total<=Math.min(price,r.maximum_fare));
  }
});
test('guest previews use segment fare and availability without stop details',()=>{
  const r={...ride,status:'active',date:'2027-01-02',departure_time:'09:00',seats_available:1,leg_used:[1,0,0],
    route_landmarks:'B, C',from_location:'A',to_location:'D'};
  const search=from=>guestRides([r],{from,to:'D'},new Date('2027-01-01T00:00:00Z'));
  assert.equal(search('B')[0].price,60);
  assert.equal(search('B')[0].route_stops,undefined);
  assert.deepEqual(search('A'),[]);
});
