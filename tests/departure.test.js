import test from "node:test";
import assert from "node:assert/strict";
import { indiaTime, canDepart, earliestTime } from "../src/lib/departure.js";

test("today in India only allows future minutes", () => {
  const now = new Date("2026-12-20T12:40:32Z");
  const today = "2026-12-20";
  assert.deepEqual(indiaTime(now), {date: today,time:"18:10"});
  assert.equal(earliestTime(today,now),"18:11");
  for(const t of ["09:00","18:10","24:00","18:60",""]) assert.equal(canDepart(today,t,now),false);
  assert.equal(canDepart(today,"18:11",now),true);
  assert.equal(canDepart("2026-12-21","09:00",now),true);
  assert.equal(canDepart("2026-12-19","23:59",now),false);
});

test("midnight rollover in IST", () => {
  const now = new Date("2026-12-20T18:29:00Z");
  assert.equal(earliestTime("2026-12-20",now),null);
  assert.equal(canDepart("2026-12-21","00:00",now),true);
  assert.equal(canDepart("2026-12-21","00:00",new Date("2026-12-20T18:30:00Z")),false);
});
