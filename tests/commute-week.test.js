import test from 'node:test';
import assert from 'node:assert/strict';
import {commuteWeek,WEEKDAYS} from '../src/lib/commute-week.js';

test('Monday starts a six-ride commute through Saturday',()=>{
  assert.deepEqual(commuteWeek('2026-12-21'),[21,22,23,24,25,26].map(d=>'2026-12-'+d));
});
test('Saturday start skips Sunday and rolls into the new year',()=>{
  assert.deepEqual(commuteWeek('2026-12-26'),['2026-12-26','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01']);
});
test('Sunday requires opt-in and all seven dates stay distinct',()=>{
  assert.equal(commuteWeek('2026-12-27')[0],'2026-12-28');
  const dates=commuteWeek('2026-12-27',WEEKDAYS);
  assert.equal(new Set(dates).size,7);
  assert.equal(dates[0],'2026-12-27');
  assert.equal(dates.at(-1),'2027-01-02');
});

test('hybrid days follow the chosen week, including a skipped start day',()=>{
  assert.deepEqual(commuteWeek('2026-12-24',['Mon','Wed','Fri']),['2026-12-25','2026-12-28','2026-12-30']);
  assert.deepEqual(commuteWeek('2026-12-24',['Sun']),['2026-12-27']);
  for(const days of [[],['Sun','Sun'],['Unknown']])assert.deepEqual(commuteWeek('2026-12-24',days),[]);
});

import {mondayOf,planPatch} from '../src/lib/commute-week.js';
test('weekly edits expire on Monday and future edits replace the exception',()=>{
  const plan={starts:'2026-12-01',skipped:[]};
  const today='2027-01-03',week=mondayOf(today),times={Tue:'09:30',Sun:'22:00'};
  assert.equal(week,'2026-12-28');
  assert.deepEqual(planPatch(plan,{kind:'week',week,times},today),{override_week:week,override_times:times});
  assert.equal(planPatch(plan,{kind:'week',week,times},'2027-01-04'),null);
  assert.deepEqual(planPatch(plan,{kind:'future',times},today),{timetable:times,override_week:null,override_times:null});
  assert.equal(planPatch(plan,{kind:'future',times:{Mon:'24:00'}},today),null);
});
test('skip and restore affect only a single date in the current booking window',()=>{
  const plan={starts:'2026-12-01',skipped:[]},today='2026-12-22',date='2026-12-28';
  const action={kind:'skip',date,skip:true};
  assert.deepEqual(planPatch(plan,action,today),{skipped:[date]});
  assert.deepEqual(planPatch({...plan,skipped:[date]},{...action,skip:false},today),{skipped:[]});
  assert.equal(planPatch(plan,{...action,date:'2026-12-29'},today),null);
});
