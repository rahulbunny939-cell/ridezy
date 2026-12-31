import test from "node:test";
import assert from "node:assert/strict";
import { checkCityRoute } from "../src/lib/city-limit.js";
import { verifyCommute } from "../src/lib/road-routes.server.js";

const trip = { start_lat: 17, start_lng: 78, end_lat: 17.4, end_lng: 78 };

test("City Commute includes 75 km and rejects even one extra metre", () => {
  for (const distance_m of [55001, 74999, 75000])
    assert.equal(checkCityRoute(trip, { distance_m }), null);
  assert.equal(checkCityRoute(trip, { distance_m: 75001 }), "city_limit");
  assert.equal(checkCityRoute({ ...trip, end_lat: 18 }, { distance_m: 50000 }), "city_limit");
  assert.equal(checkCityRoute({ ...trip, end_lat: null }), "no_route");
});

test("server checks the selected route even when the client understates distance", async t => {
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true, json: async () => ({ routes: [{ distance: 75001 }, { distance: 75000 }] }),
  }));
  assert.equal((await verifyCommute({ ...trip, route_distance_km: 10 })).reason, "city_limit");
  assert.deepEqual(await verifyCommute({ ...trip, route_index: 1 }), { reason: null, distance: 75, metres: 75000, geometry: [] });
  assert.equal((await verifyCommute({ ...trip, route_index: 2 })).reason, "no_route");
});

test("unavailable routing cannot authorize a city ride", async t => {
  t.mock.method(globalThis, "fetch", async () => { throw Error("offline"); });
  assert.equal((await verifyCommute(trip)).reason, "no_route");
});
