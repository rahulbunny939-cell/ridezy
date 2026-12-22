import { matchStops } from './ride-segments.js';
import { canDepart } from './departure.js';

export function guestRides(rides, search, now = new Date()) {
  const matches = (query, label) => String(label || '').toLowerCase().includes(query.toLowerCase());
  return rides.filter(r =>
    r.status === 'active' && !r.paused && !r.office_only && !r.women_only &&
    r.seats_available > 0 && canDepart(r.date, r.departure_time, now) &&
    (matches(search.from, r.from_location) || matches(search.from, r.route_landmarks)) &&
    (matches(search.to, r.to_location) || matches(search.to, r.route_landmarks))
  ).flatMap(r => {
    const segment = matchStops(r, search.from, search.to);
    if (r.route_stops && !segment?.seats) return [];
    return [{
    id: r.id, time: r.departure_time, vehicle: r.vehicle_type,
    seats: segment?.seats ?? r.seats_available, price: segment?.price ?? r.price_per_seat
    }];
  }).slice(0, 20);
}
