import { indiaTime } from './departure.js';
import { shortLocation, spacedPhone } from './format.js';

const HOUR = 3600000, DAY = 24 * HOUR;
const zone = { timeZone: 'Asia/Kolkata' };
const many = (n, one) => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`;
export const firstName = (person) => person?.name.split(' ')[0] || 'them';

// How long something has waited.
export function waited(since, now = Date.now()) {
  const ms = Math.max(0, now - Date.parse(since));
  return ms < HOUR ? many(Math.max(1, Math.floor(ms / 60000)), 'minute') : ms < DAY ? many(Math.floor(ms / HOUR), 'hour') : many(Math.floor(ms / DAY), 'day');
}

// "today", "yesterday" or "24 December". Takes a day like 2026-12-24 or a moment.
export function dayName(value, now = new Date()) {
  const date = value.length > 10 ? indiaTime(new Date(value)).date : value, today = indiaTime(now).date;
  if (date === today) return 'today';
  if (date === indiaTime(new Date(now.getTime() - DAY)).date) return 'yesterday';
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(date.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }), timeZone: 'UTC' });
}
const clock = (time) => { const [h, m] = time.split(':'); return `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`; };
export const dayTime = (at, now) => `${dayName(at, now)} at ${new Date(at).toLocaleTimeString('en-IN', { ...zone, hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase()}`;
const capital = (text) => text[0].toUpperCase() + text.slice(1);
export const DayName = (value) => capital(dayName(value));

const place = (label) => shortLocation(label).split(',')[0];
const trip = (t, now) => [`${place(t.from)} to ${place(t.to)}`, dayName(t.date, now)].join(', ') + (t.time ? ` at ${clock(t.time)}` : '');
const phoneOf = (person) => (person?.phone ? { phone: person.phone } : 'Not added');
const TOPICS = { ride_issue: 'Ride', payment: 'Payment', verification: 'Verification', safety: 'Safety', feedback: 'Feedback' };
export const PAPERS = (s) => (!s ? 'Old photos' : s.tier === 3 ? 'Licence and vehicle' : s.kind);
const spacedPlate = (plate) => plate?.replace(/^([A-Z]{2})(\d{1,2})([A-Z]*)(\d+)$/, '$1 $2 $3 $4');

// The words for one waiting item: its row in the list and the top of its details.
// facts are [name, value] pairs. A value of { phone } becomes a link to call.
export function jobView(j, now = new Date()) {
  const name = j.person?.name || 'Former member', who = firstName(j.person), since = capital(dayTime(j.since, now));
  if (j.kind === 'safety') return { filter: 'safety', title: name, line: 'Safety report', heading: `${name} was reported`, sub: `By ${j.by?.name || 'someone who left'}, ${dayTime(j.since, now)}`, quote: j.text || 'They didn’t say what happened.', facts: [
    j.trip && ['Trip', capital(trip(j.trip, now))],
    j.by && [`${firstName(j.by)}'s phone`, phoneOf(j.by)],
    j.person && [`${who}'s phone`, phoneOf(j.person)],
    j.blocked && ['Blocked', `${firstName(j.by)} has blocked ${who}`],
    ['Earlier reports', j.earlier.length ? `${j.earlier.length}, latest ${dayName([...j.earlier].sort().at(-1), now)}` : 'None'],
    j.person && ['Next trip', j.next ? `${capital(dayName(j.next.date, now))} at ${clock(j.next.time)}${j.next.people ? `, ${many(j.next.people, 'passenger')}` : ''}` : 'None'],
  ].filter(Boolean) };
  if (j.kind === 'missed') return { filter: 'safety', title: name, line: `Missed ${j.count} pickups`, heading: `${name} missed ${j.count} pickups`, sub: j.dates[0] ? `The latest was ${dayName(j.dates[0], now)}` : '', facts: [
    j.dates.length > 0 && ['Dates', j.dates.slice(0, 5).map((d) => capital(dayName(d, now))).join(', ')],
    j.person && ['Rides', rides(j.person)], j.person && [`${who}'s phone`, phoneOf(j.person)]].filter(Boolean) };
  if (j.kind === 'pay') return { filter: 'pay', title: `₹${j.amount} not received`, line: [j.host, j.passenger].map((p) => p?.name || 'Former member').join(' and '), heading: `₹${j.amount} not received`,
    sub: `${j.host?.name || 'The host'} reported this ${dayTime(j.since, now)}`, facts: [
      ['Trip', capital(trip(j.trip, now))],
      ['Host', j.host ? { name: j.host.name, phone: j.host.phone } : 'Former member'],
      ['Passenger', j.passenger ? { name: j.passenger.name, phone: j.passenger.phone } : 'Former member'],
      [`${j.passenger ? firstName(j.passenger) : 'Passenger'} says`, j.said ? `Paid ${j.method === 'cash' ? 'in cash' : 'by UPI'}, ${dayTime(j.said, now)}` : 'Nothing yet'],
      [`${j.host ? firstName(j.host) : 'Host'} says`, 'It didn’t arrive']] };
  if (j.kind === 'id') { const s = j.submission; return { filter: 'id', title: name, line: PAPERS(s), heading: name, sub: `${PAPERS(s)}, sent ${dayTime(j.since, now)}`, facts: (s?.tier === 3
    ? [['Licence number', s.dl], ['Expires', dayName(s.expiry, now)], ['Vehicle', spacedPlate(s.plate)]]
    : [['Gender given', j.gender ? capital(j.gender) : 'Not given'], ['Office or college', j.office || 'Not given']]) }; }
  return { filter: 'help', title: name, line: j.reply ? `You replied: ${j.reply}` : j.text || j.subject, heading: `${name} needs help`, sub: `${TOPICS[j.category] ?? 'Help'}, ${since.toLowerCase()}`, quote: j.text || j.subject,
    facts: [j.person && ['Email', j.person.email || 'None'], j.person && ['Phone', { ...phoneFact(j.person) }], j.reply && ['Last reply', j.reply]].filter(Boolean) };
}
const phoneFact = (p) => (p.phone ? { phone: p.phone, note: p.verified ? '' : 'not verified' } : { note: 'Not added' });
export const rides = (p) => (p.rides ? `${p.rides}${p.rating ? `, rated ${p.rating.toFixed(1)}` : ''}` : 'None yet');
export { spacedPhone };
