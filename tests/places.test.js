import test from "node:test";
import assert from "node:assert/strict";
import { placesFrom, remember, places } from "../src/lib/places.js";

test("only named Indian places with coordinates, deduplicated and in lat/lng order", () => {
  const valid = {properties:{countrycode:"IN",name:"Station",city:"City"},geometry:{coordinates:[77,12]}};
  const abroad = {...valid, properties:{name:"Other", countrycode:"NP"}};
  assert.deepEqual(placesFrom([{}, valid, abroad, valid]), [{label:"Station, City",lat:12,lng:77}]);
});

test("recent selections are unique, newest first and capped at six", () => {
  let list = [];
  for (let i=0;i<9;i++) list = remember(list,{label:String(i)});
  assert.deepEqual(remember(list,{label:"5"}).map(p=>p.label),["5","8","7","6","4","3"]);
});

test("autocomplete restricts country and nearby search uses requested point", async t => {
  const urls = [];
  t.mock.method(globalThis, "fetch", async url => {
    urls.push(new URL(url));
    return {ok:true, json:async()=>({features:[]})};
  });
  await places({query:"Central station"});
  await places({point:{lat:12,lng:77}});
  assert.equal(urls[0].searchParams.get("countrycode"),"IN");
  assert.equal(urls[1].pathname,"/reverse");
  assert.equal(urls[1].searchParams.get("lat"),"12");
  assert.equal(urls[1].searchParams.get("lon"),"77");
  assert.equal(urls[1].searchParams.get("radius"),"3");
});
