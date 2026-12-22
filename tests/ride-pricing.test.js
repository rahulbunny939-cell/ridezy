import test from 'node:test';
import assert from 'node:assert/strict';
import { RATES, pricingFields, validRate } from '../src/lib/ride-pricing.js';
import { verifyRoute } from '../src/lib/road-routes.server.js';

test('host rates use half-rupee steps and fixed limits', () => {
  for (const rate of [3.5,4,4.5,5,5.5,6,6.5]) assert.ok(validRate(rate,'Car'));
  for (const rate of [3,3.6,7,NaN,Infinity,null,"5"]) {
    assert.equal(validRate(rate,'Car'), false);
    assert.equal(pricingFields(6.4,rate,1,'Car'), null);
  }
});

test('seat count does not change the selected rate or per-passenger price', () => {
  for (const seats of [1,2,3,4,5,6]) {
    const fare = pricingFields(6.4,5,seats,'Car');
    assert.equal(fare.price_per_seat,32);
    assert.equal(fare.ride_total,32*seats);
    assert.equal(fare.minimum_fare,22);
    assert.equal(fare.maximum_fare,42);
  }
  assert.equal(pricingFields(10,5,7,'Car'),null);
  assert.equal(pricingFields(10,4,2,'Bike'),null);
  assert.equal(pricingFields(0,5,1,'Car'),null);
});

test('intercity fare uses verified route distance', async t => {
  t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({routes:[{distance:100000}]})}));
  const checked = await verifyRoute({start_lat:17,start_lng:78,end_lat:17.7,end_lng:78,route_distance_km:500},'intercity');
  assert.equal(pricingFields(checked.distance, 5, 1, 'Car').price_per_seat, 500);
});

test('vehicle defaults and bike limits are independent of car limits', () => {
  assert.equal(RATES.Car.initial, 5);
  assert.equal(RATES.Bike.initial, 4);
  for (const rate of [3,3.5,4,4.5,5]) assert.ok(validRate(rate,'Bike'));
  for (const rate of [2.5,3.25,5.5,6.5]) assert.equal(pricingFields(10,rate,1,'Bike'),null);
  const bike = pricingFields(10,RATES.Bike.initial,1,'Bike');
  assert.deepEqual([bike.minimum_fare,bike.price_per_seat,bike.maximum_fare],[30,40,50]);
});
