import assert from 'node:assert/strict';
import test from 'node:test';
import { dayName, dayTime, firstName, jobView, PAPERS, rides, waited } from '../src/lib/waiting-view.js';

const now = new Date('2026-12-27T06:30:00Z'); // noon in India
const ago = (hours) => new Date(now.getTime() - hours * 3600000).toISOString();
const person = (name, x = {}) => ({ id: name, name, phone: '9876543210', email: 'a@b.c', verified: true, rides: 3, rating: 4.5, role: 'user', ...x });
const trip = { from: 'Uppal, Hyderabad', to: 'HITEC City, Hyderabad', date: '2026-12-27', time: '08:15' };
const fact = (view, name) => view.facts.find(([n]) => n === name)?.[1];

test('waiting time is short and never negative', () => {
  assert.deepEqual([0.01, 0.5, 1, 5, 24, 80].map((h) => waited(ago(h), now.getTime())), ['1 minute', '30 minutes', '1 hour', '5 hours', '1 day', '3 days']);
  assert.equal(waited(ago(-2), now.getTime()), '1 minute');
});

test('days are named by the clock in India, not the server', () => {
  assert.equal(dayName('2026-12-27', now), 'today');
  assert.equal(dayName('2026-12-26', now), 'yesterday');
  assert.equal(dayName('2026-12-24', now), '24 December');
  assert.equal(dayName('2025-12-24', now), '24 December 2025');
  // 19:00 UTC on the 26th is already half past midnight on the 27th in India.
  assert.equal(dayTime('2026-12-26T19:00:00Z', now), 'today at 12:30 am');
  assert.equal(dayTime('2026-12-26T18:00:00Z', now), 'yesterday at 11:30 pm');
});

test('a safety report shows what staff need to decide', () => {
  const view = jobView({ kind: 'safety', id: 's', since: ago(2), person: person('Kiran Kumar'), by: person('Meera Rao'), text: 'Unsafe', blocked: true, trip,
    earlier: [ago(50), ago(600)], next: { ...trip, date: '2026-12-28', time: '18:30', people: 1 } }, now);
  assert.equal(view.heading, 'Kiran Kumar was reported');
  assert.equal(view.sub, 'By Meera Rao, today at 10:00 am');
  assert.equal(fact(view, 'Trip'), 'Uppal to HITEC City, today at 8:15 am');
  assert.equal(fact(view, 'Earlier reports'), '2, latest 25 December');
  assert.equal(fact(view, 'Next trip'), '28 December at 6:30 pm, 1 passenger');
  assert.deepEqual(fact(view, "Kiran's phone"), { phone: '9876543210' });
});

test('every kind still reads properly when the account is gone', () => {
  const jobs = [{ kind: 'safety', by: null, text: '', blocked: false, trip: null, earlier: [], next: null }, { kind: 'missed', count: 3, dates: [] },
    { kind: 'pay', amount: 88, trip, host: null, passenger: null, method: '', said: null }, { kind: 'id', gender: '', office: '', submission: null }, { kind: 'help', category: 'other', subject: 'Hi', text: '', reply: '' }];
  for (const job of jobs) {
    const view = jobView({ id: 'x', since: ago(1), person: null, ...job }, now), words = JSON.stringify(view);
    assert.doesNotMatch(words, /undefined|null|NaN|Invalid/, job.kind);
    assert.match(words, /Former member/, job.kind);
  }
});

test('payments, papers and small words', () => {
  const pay = jobView({ kind: 'pay', id: 'b', since: ago(30), amount: 88, trip, host: person('Vikram Singh'), passenger: person('Asha Rao', { phone: '' }), method: 'cash', said: ago(31) }, now);
  assert.equal(fact(pay, 'Asha says'), 'Paid in cash, yesterday at 5:00 am');
  assert.deepEqual(fact(pay, 'Host'), { name: 'Vikram Singh', phone: '9876543210' });
  const licence = jobView({ kind: 'id', id: 'i', since: ago(1), person: { id: 'x', name: 'Sana Khan' }, submission: { tier: 3, dl: 'TS09', expiry: '2035-01-01', plate: 'TS09AB1234' } }, now);
  assert.equal(fact(licence, 'Vehicle'), 'TS 09 AB 1234');
  assert.equal(fact(licence, 'Expires'), '1 January 2035');
  assert.deepEqual([PAPERS(null), PAPERS({ tier: 3 }), PAPERS({ tier: 2, kind: 'Passport' })], ['Old photos', 'Licence and vehicle', 'Passport']);
  assert.deepEqual([firstName(null), rides({ rides: 0 }), rides({ rides: 4, rating: null })], ['them', 'None yet', '4']);
});
