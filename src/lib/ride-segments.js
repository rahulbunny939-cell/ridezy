import { haversineKm } from './city-limit.js';

// Project points onto the chosen road geometry. Scale cumulative length to OSRM metres.
export function orderedStops(route, from, to, points = []) {
  const path = route?.geometry;
  const length = Math.round(route?.distance_m);
  if (!path?.length || !Number.isFinite(length) || length < 1) return null;
  const vertices = path.map(([lng, lat]) => ({ lat, lng }));
  const cumulative = [0];
  for (let i=1; i<vertices.length; i++)
    cumulative.push(cumulative[i-1] + haversineKm(vertices[i-1], vertices[i]));
  const total = cumulative.at(-1);
  if (!(total > 0)) return null;
  const mid = [];
  for (const point of points) {
    let nearest = Infinity, along = 0;
    const scale = Math.cos(point.lat * Math.PI / 180);
    for (let i=1; i<vertices.length; i++) {
      const a = vertices[i-1], b = vertices[i];
      const x = (b.lng-a.lng)*scale, y = b.lat-a.lat;
      const dot = (point.lng-a.lng)*scale*x + (point.lat-a.lat)*y;
      const t = Math.max(0, Math.min(1, dot/(x*x+y*y || 1)));
      const dist = haversineKm(point, {lat:a.lat+t*y, lng:a.lng+t*(b.lng-a.lng)});
      if (dist < nearest) {
        nearest = dist;
        along = cumulative[i-1] + t*(cumulative[i]-cumulative[i-1]);
      }
    }
    const metres = Math.round(length * along / total);
    if (nearest > 0.3 || metres <= 0 || metres >= length ||
        mid.some(p => p.metres === metres || p.label === point.label)) return null;
    mid.push({label:point.label, lat:point.lat, lng:point.lng, metres});
  }
  return [{label:from,metres:0}, ...mid.sort((a,b)=>a.metres-b.metres), {label:to,metres:length}];
}

export function segmentQuote(ride, start, end) {
  const stops = ride.route_stops;
  if (!Array.isArray(stops) || !Number.isInteger(start) || !Number.isInteger(end) ||
      start < 0 || end <= start || end >= stops.length) return null;
  const length = stops.at(-1).metres;
  const metres = stops[end].metres - stops[start].metres;
  if (!(metres > 0 && metres <= length)) return null;
  const capacity = ride.segment_capacity ?? ride.seats_total;
  let seats = capacity;
  for (let leg=start; leg<end; leg++) seats = Math.min(seats, capacity - (ride.leg_used?.[leg] ?? 0));
  // Round down once per booking so adjacent bookings never exceed one full fare.
  const prorate = value => Math.floor(value * metres / length);
  const price = prorate(Math.min(ride.price_per_seat, ride.maximum_fare ?? ride.price_per_seat));
  return { seats, metres, price, minimum: prorate(ride.minimum_fare || 0),
    pickup: stops[start].label, drop: stops[end].label };
}

export function matchStops(ride, from, to) {
  const stops = ride.route_stops;
  if (!stops) return null;
  const match = (p,q) => p.label.toLowerCase().includes(q.trim().toLowerCase());
  for (let i=0; i<stops.length-1; i++) {
    if (from && !match(stops[i],from)) continue;
    for (let j=stops.length-1; j>i; j--) {
      if (to && !match(stops[j],to)) continue;
      return {start:i, end:j, ...segmentQuote(ride,i,j)};
    }
  }
  return null;
}
