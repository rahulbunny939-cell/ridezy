import { haversineKm } from "./city-limit.js";

// Space suggestions by road length so dense city geometry doesn't crowd out later stops.
export function suggestStops(route) {
  const path = route?.geometry;
  if (!path?.length || !(route.distance_m >= 100)) return [];
  const vertices = path.map(([lng, lat]) => ({ lat, lng }));
  const lengths = [0];
  for (let i = 1; i < vertices.length; i++) {
    lengths.push(lengths[i-1] + haversineKm(vertices[i-1], vertices[i]));
  }
  const total = lengths.at(-1);
  if (!(total > 0)) return [];
  const count = Math.min(8, Math.max(1, Math.floor(route.distance_m / 1000)));
  const stops = [];
  let edge = 1;
  for (let id = 1; id <= count; id++) {
    const fraction = id / (count + 1);
    const target = total * fraction;
    while (lengths[edge] < target) edge++;
    const a = vertices[edge-1], b = vertices[edge];
    const t = (target - lengths[edge-1]) / (lengths[edge] - lengths[edge-1]);
    const metres = Math.round(route.distance_m * fraction);
    const distance = metres < 1000 ? metres + " m" : (metres / 1000).toFixed(1) + " km";
    let offset = 0;
    const name = route.roadSections?.find(section => {
      offset += section.distance;
      return offset >= metres;
    })?.name;
    stops.push({ id, name, distance, label: (name || "Route stop " + id) + " (" + distance + ")",
      lat: a.lat + t * (b.lat - a.lat), lng: a.lng + t * (b.lng - a.lng) });
  }
  return stops;
}
