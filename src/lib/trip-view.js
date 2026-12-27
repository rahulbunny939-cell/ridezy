import { indiaTime } from './departure.js';
import { formatRideDate } from './format.js';
import { paymentWindowOpen } from './settlement.js';

const first = (name) => String(name || 'your co-rider').split(' ')[0];
export const fareOf = (b) => Number(b.price_per_seat || 0) + Number(b.late_fee || 0);
export const tripDay = (date, now) => {
  const today = indiaTime(now).date;
  const yesterday = indiaTime(new Date((now ?? new Date()).getTime() - 86400000)).date;
  return date === today ? 'Today' : date === yesterday ? 'Yesterday' : formatRideDate(date);
};
const minutes = (n) => (n < 1 ? 'less than 1 min' : `${n} min`);

// What a booking means right now, for the list and the details.
// when: the filter it belongs to. step: 0 requested, 1 confirmed, 2 riding, 3 paid. need: it is waiting for this person.
export function riderTrip(b, now = new Date()) {
  const host = first(b.driver_name), fare = `₹${fareOf(b)}`, clock = indiaTime(now);
  const past = b.date < clock.date;
  const view = (when, step, status, title, extra) => ({ when, step, status, title, ...extra });
  if (b.status === 'declined') {
    if (b.no_show) return view('off', 0, 'Missed', `${host} marked you as not there`);
    if (b.cancelled_by === 'rider') return view('off', 0, 'Cancelled', 'You cancelled this ride');
    if (b.cancelled_by === 'driver') return view('off', 0, 'Cancelled', `${host} cancelled this ride`);
    return view('off', 0, 'Declined', `${host} couldn't take you`);
  }
  if (b.status !== 'accepted') return past ? view('off', 0, 'No answer', `${host} didn't answer`)
    : view('up', 0, 'Waiting for a yes', `Waiting for ${host}`, { pending: true });
  if (b.ride_status === 'in_progress') return view('up', 2, 'Riding', `Riding with ${host}`, { riding: true });
  if (b.ride_status === 'completed') {
    if (b.payment_status === 'paid') return view('done', 3, 'Paid', 'Ride paid', { completed: true });
    if (b.payment_status === 'not_paid') return view('done', 2.5, 'Not paid', `${fare} wasn't paid`, { completed: true });
    if (b.payment_status === 'disputed') return view('done', 2.5, 'Payment problem', `${host} says ${fare} didn't arrive`, { completed: true });
    if (b.payment_status === 'reported_paid') return view('done', 2.75, 'Payment sent', `${host} will confirm ${fare}`, { completed: true });
    const open = paymentWindowOpen(b, now.getTime());
    return view('done', 2.5, open ? `Pay ${fare}` : 'Settling', open ? `Pay ${host} ${fare}` : 'Settling this ride', { completed: true, pay: open, need: open });
  }
  if (b.heading) {
    const known = Number.isInteger(b.eta_minutes);
    const fresh = now.getTime() - Date.parse(b.host_live_at) <= 30000;
    const away = known && `${minutes(b.eta_minutes)} away`;
    return view('up', 1.5, away ? (fresh ? away : `Last seen ${away}`) : 'On the way',
      away ? `${host} ${fresh ? 'is' : 'was last seen'} ${away}` : `${host} is on the way`, { coming: true, need: true });
  }
  if (past) return view('old', 1, 'Not started', "This ride wasn't started", { stale: true });
  return b.date === clock.date && b.departure_time <= clock.time
    ? view('up', 1, 'Waiting for host', `Waiting for ${host} to set off`, { confirmed: true })
    : view('up', 1, 'Confirmed', `You're riding with ${host}`, { confirmed: true });
}

// Where one passenger is, for the host.
export function passengerStage(b, now = new Date()) {
  if (b.status === 'pending') return 'pending';
  if (b.status !== 'accepted') return b.no_show ? 'absent' : b.cancelled_by ? 'cancelled' : 'declined';
  if (b.ride_status === 'in_progress') return 'riding';
  if (b.ride_status === 'completed') {
    if (['paid', 'disputed', 'not_paid'].includes(b.payment_status)) return b.payment_status;
    return !paymentWindowOpen(b, now.getTime()) ? 'settling' : b.payment_status === 'reported_paid' ? 'reported' : 'unpaid';
  }
  return b.heading ? 'coming' : 'accepted';
}

export function hostTrip(ride, requests, now = new Date()) {
  const clock = indiaTime(now), past = ride.date < clock.date;
  const staged = requests.map((r) => ({ stage: passengerStage(r, now), name: first(r.rider_name), full: r.rider_name, fare: fareOf(r) }));
  const at = (...stages) => staged.filter((r) => stages.includes(r.stage));
  const asking = past ? [] : at('pending'), aboard = at('accepted', 'coming', 'riding', 'unpaid', 'reported', 'settling', 'paid', 'disputed', 'not_paid');
  const finished = aboard.length > 0 && at('accepted', 'coming', 'riding').length === 0;
  const free = Number(ride.available_seats ?? ride.seats_available ?? 0);
  const who = (list, one, many) => (list.length === 1 ? `${list[0].name} ${one}` : `${list.length} people ${many}`);
  const names = (list) => (list.length === 1 ? list[0].name : `${list.length} riders`);
  const base = {
    when: ride.status === 'closed' ? 'off' : finished && !asking.length ? 'done' : past ? 'old' : 'up',
    people: aboard.length === 1 ? aboard[0].full : aboard.length ? `${aboard.length} riders` : past ? 'No riders' : 'No riders yet',
    pos: at('riding').length ? 1 : finished ? 2 : 0,
    free, earned: aboard.filter((r) => r.stage !== 'not_paid').reduce((sum, r) => sum + r.fare, 0),
  };
  const say = (status, title, need = false) => ({ ...base, status, title, need });
  if (ride.status === 'closed') return say('Closed', 'This ride is closed');
  if (asking.length) return say(`${asking.length} ${asking.length === 1 ? 'request' : 'requests'}`, who(asking, 'wants a seat', 'want a seat'), true);
  const [reported, due, riding, coming, ready] = [at('reported'), at('unpaid'), at('riding'), at('coming'), at('accepted')];
  if (coming.length) return say('On your way', `Pick up ${names(coming)}`);
  if (riding.length) return say('Riding', `Riding with ${names(riding)}`);
  if (ready.length && !past) return ride.date === clock.date ? say('Today', `Pick up ${names(ready)}`)
    : say('Ready to go', `Ready for ${formatRideDate(ride.date)}`);
  if (reported.length) return say('Confirm payment', `Did ${reported[0].name} pay ₹${reported[0].fare}?`, true);
  if (due.length) return say('Payment due', `Waiting for ₹${due.reduce((sum, r) => sum + r.fare, 0)}`);
  if (at('disputed').length) return say('Payment problem', 'Payment problem reported');
  if (at('not_paid').length) return say('Not paid', `₹${at('not_paid').reduce((sum, r) => sum + r.fare, 0)} wasn't paid`);
  if (at('settling').length) return say('Settling', 'Settling this ride');
  if (finished) return say('Paid', 'Ride paid');
  if (past) return say(ready.length ? 'Not started' : 'Ended', ready.length ? "This ride wasn't started" : 'Nobody joined this ride');
  return say(ride.paused ? 'Paused' : `${free} ${free === 1 ? 'seat' : 'seats'} free`, ride.paused ? 'This ride is paused' : 'No requests yet');
}

// Today first, then older trips still waiting for this person, then what's coming, then the past, newest first.
export function sortTrips(trips, now = new Date()) {
  const today = indiaTime(now).date;
  const group = (t) => (t.view.when !== 'off' && t.date === today ? 0 : t.view.need && t.date < today ? 1 : t.date > today && t.view.when !== 'off' ? 2 : 3);
  const time = (t) => `${t.date} ${t.time}`;
  return trips.map((t) => ({ ...t, group: group(t) }))
    .sort((a, b) => a.group - b.group || (a.group === 3 ? time(b).localeCompare(time(a)) : time(a).localeCompare(time(b))));
}
