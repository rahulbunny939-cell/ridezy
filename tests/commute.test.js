import test from 'node:test';
import assert from 'node:assert/strict';
import {commuteStops,matchCommutes,publicRoute} from '../src/lib/commute.server.js';
import {segmentQuote} from '../src/lib/ride-segments.js';

const stops=commuteStops({geometry:[[78,17],[78.04,17],[78.04,17.04]],metres:8000},'A','D');
const ride={auto_commute:true,trip_type:'commute',status:'active',date:'2099-01-01',departure_time:'09:00',
  seats_total:1,price_per_seat:40,route_stops:stops};
const route=async points=>(a,b)=>points[a].metres===points[b].metres?1000:1001;

test('on-route points follow bends, partial fare excludes both 1000 m walks',async()=>{
  const [result]=await matchCommutes([ride],stops[40],stops[120],route);
  assert.equal(stops[40].lat,17);
  assert.equal(stops[120].lng,78.04);
  assert.equal(result.match.price,20);
  assert.equal(result.match.walkIn,1000);
  assert.equal(result.match.walkOut,1000);
  assert.equal(result.match.metres,4000);
  assert.equal(publicRoute(result).route_stops,undefined);
});

test('reject reverse travel, 1001 m at either end, past departures and intercity',async()=>{
  for(const over of [0,1]){
    assert.deepEqual(await matchCommutes([ride],stops[40],stops[120],async()=> (a,b)=>
      (over===0?a===0:b===1)?1001:0),[]);
  }
  assert.deepEqual(await matchCommutes([ride],stops[120],stops[40],route),[]);
  assert.deepEqual(await matchCommutes([{...ride,date:'2001-01-01'},{...ride,trip_type:'intercity'}],stops[0],stops[160],route),[]);
});

test('a passenger can board at the exact exit of a previous passenger',async()=>{
  const occupied={...ride,leg_used:stops.slice(1).map((_,i)=>i<80?1:0)};
  assert.equal(segmentQuote(occupied,79,160).seats,0);
  assert.equal(segmentQuote(occupied,80,160).seats,1);
  const [next]=await matchCommutes([occupied],stops[80],stops[160],route);
  assert.equal(next.match.start,80);
  assert.equal(next.match.price,20);
  assert.deepEqual(await matchCommutes([occupied],stops[20],stops[140],route),[]);
});

test('network routing counts both snap gaps, rejects disconnected walks',async t=>{
  let gap=10,d=980;
  t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({
    code:'Ok',sources:stops.map(()=>({distance:gap})),destinations:stops.map(()=>({distance:gap})),
    distances:stops.map(()=>stops.map(()=>d))
  })}));
  const run=()=>matchCommutes([ride],stops[40],stops[120]);
  assert.equal((await run()).length,1);
  gap=11;
  assert.deepEqual(await run(),[]);
  gap=0;d=null;
  assert.deepEqual(await run(),[]);
});

import {getRoadRoutes,verifyRoute} from '../src/lib/road-routes.server.js';
test('alternate route survives reordering and fails closed if withdrawn',async t=>{
  const make=lat=>({geometry:{coordinates:[[78,17],[78.01,lat],[78.02,17]]},duration:300,distance:3000});
  let routes=[make(17.001),make(17.002)];
  t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({routes})}));
  const preview=await getRoadRoutes({startLat:17,startLng:78,endLat:17,endLng:78.02});
  const input={start_lat:17,start_lng:78,end_lat:17,end_lng:78.02,route_index:1,route_key:preview.routes[1].key};
  routes.reverse();
  const verified=await verifyRoute(input,'commute');
  assert.deepEqual(verified.geometry,preview.routes[1].geometry);
  routes.shift();
  assert.equal((await verifyRoute(input,'commute')).reason,'fare_changed');
});
