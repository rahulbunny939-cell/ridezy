import test from 'node:test';
import assert from 'node:assert/strict';
import { seatOptions, seatQuote, repeatPrice, CATEGORIES, RATES, pricingFields, validRate } from '../src/lib/ride-pricing.js';
import { verifyRoute } from '../src/lib/road-routes.server.js';

test('host rates use quarter-rupee steps and fixed limits', () => {
  for (const rate of [3.5,4,4.5,5,5.25,5.5]) assert.ok(validRate(rate,'Car'));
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
    assert.equal(fare.maximum_fare,35);
  }
  assert.equal(pricingFields(10,5,7,'Car'),null);
  assert.equal(pricingFields(10,4,2,'Bike'),null);
  assert.equal(pricingFields(0,5,1,'Car'),null);
});

test('intercity fare uses verified route distance', async t => {
  t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({routes:[{distance:100000}]})}));
  const checked = await verifyRoute({start_lat:17,start_lng:78,end_lat:17.7,end_lng:78,route_distance_km:500},'intercity');
  assert.equal(pricingFields(checked.distance, 2.3, 1, 'Car', CATEGORIES.Intercity).price_per_seat, 230);
});

test('vehicle defaults and bike limits are independent of car limits', () => {
  assert.equal(RATES.Car.initial, 4.5);
  assert.equal(RATES.Bike.initial, 3);
  for (const rate of [2,2.5,3,3.5,4]) assert.ok(validRate(rate,'Bike'));
  for (const rate of [1.5,3.2,4.5,5]) assert.equal(pricingFields(10,rate,1,'Bike'),null);
  const bike = pricingFields(10,RATES.Bike.initial,1,'Bike');
  assert.deepEqual([bike.minimum_fare,bike.price_per_seat,bike.maximum_fare],[20,30,40]);
});

import {priceCategory} from '../src/lib/pricing-zone.js';

test('metro requires both ends in one zone and a road trip up to 75 km', () => {
  const route = {start_lat:17.44,start_lng:78.35,end_lat:17.4,end_lng:78.48};
  assert.equal(priceCategory(route,75),'Metro');
  assert.equal(priceCategory({...route,end_lat:17.25,end_lng:78.89},68.2),'Regional');
  assert.equal(priceCategory({},50),'Regional');
  assert.equal(priceCategory(route,75.001),'Intercity');
});
test('suggested car fares and category boundaries', () => {
  for (const [key,km,total] of [['Metro',20.3,91],['Regional',40,110],['Intercity',268,616]]) {
    const rates=CATEGORIES[key];
    assert.equal(pricingFields(km,rates.Car.initial,1,'Car',rates).price_per_seat,total);
    assert.equal(validRate(rates.Car.max+rates.Car.step,'Car',rates),false);
    assert.ok(validRate(rates.Bike.initial,'Bike',rates));
  }
});

test('regional seat prices and full collection use the selected total', () => {
  const rates = CATEGORIES.Regional;
  for (const [vehicle,seats,min,defaultPrice,max] of [['Car',3,120,165,210],['Bike',1,75,105,135]]) {
    const options = seatOptions(60,seats,vehicle,rates);
    assert.deepEqual([options.amounts[0], options.suggested.price_per_seat, options.amounts.at(-1)], [min,defaultPrice,max]);
    const picked = seatQuote(options,min+5,60,seats);
    assert.equal(picked.ride_total,(min+5)*seats);
    assert.equal(repeatPrice(60,picked.rate_per_km,seats,vehicle,rates).price_per_seat,min+5);
    for (const bad of [min-1,min+1,max+1,defaultPrice+0.5]) assert.equal(seatQuote(options,bad,60,seats),null);
  }
});
test('amount steps preserve irregular bounds and recommendations', () => {
  const {amounts}=seatOptions(268,1,'Car',CATEGORIES.Intercity);
  assert.deepEqual(amounts.slice(0,3),[402,410,420]);
  assert.ok(amounts.includes(616));
  assert.equal(amounts.at(-1),804);
  assert.deepEqual(seatOptions(2,1,'Car',CATEGORIES.Metro).amounts,[7,8,9,10,11]);
});
