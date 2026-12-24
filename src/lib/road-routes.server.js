import {createHash} from 'node:crypto';
import { checkCityRoute, CITY_LIMIT } from "./city-limit.js";

export async function verifyCommute(data) {
  return verifyRoute(data, "commute");
}

export async function verifyRoute(data, trip) {
  const { start_lat, start_lng, end_lat, end_lng } = data;
  if (![start_lat, start_lng, end_lat, end_lng].every(Number.isFinite)) return { reason: "no_route" };
  if (trip === "commute" && checkCityRoute(data) === "city_limit") return { reason: "city_limit" };
  const { routes } = await getRoadRoutes({ startLat: start_lat, startLng: start_lng, endLat: end_lat, endLng: end_lng });
  const route = trip==='commute' && data.route_key
    ? routes.find(candidate=>candidate.key===data.route_key)
    : routes[data.route_index ?? 0];
  if(!route && routes.length && data.route_key)return {reason:'fare_changed'};
  if (!(route?.distance_m > 0) || route.distance_m > 2000000) return { reason: "no_route" };
  return { reason: trip === "commute" ? checkCityRoute(data, route) : null, distance: route.distance_km, metres: route.distance_m, ...(trip==="commute" && route.roadSections.length && {sections:route.roadSections}), geometry: route.geometry };
}

export async function getRoadRoutes(data) {
  const base = `https://router.project-osrm.org/route/v1/driving/${data.startLng},${data.startLat};${data.endLng},${data.endLat}`;
  const fetchRoutes = async (alts) => {
    const url = `${base}?alternatives=${alts}&steps=true&overview=full&geometries=geojson`;
    const res = await fetch(url, { headers: { "User-Agent": "Ridezy/1.0 (hello@ridezy.app)" } });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json.routes) ? json.routes : [];
  };
  const majorRoad = (r) => {
    const steps = (r.legs || []).flatMap((l) => l.steps || []);
    let best = null;
    for (const s of steps) {
      const name = String(s.name || "").trim();
      if (!name) continue;
      if (!best || (s.distance || 0) > best.len) best = { name, len: s.distance || 0 };
    }
    return best?.name || "";
  };
  const toRoute = (r, i) => ({
    index: i,
    key:createHash('sha256').update(JSON.stringify(r.geometry?.coordinates || [])).digest('hex'),
    label: i === 0 ? "Fastest" : "Alternative",
    distance_m: r.distance,
    distance_km: r.distance > CITY_LIMIT * 1000 ? Math.ceil(r.distance / 100) / 10 : Math.max(0.1, Number((r.distance / 1000).toFixed(1))),
    duration_min: Math.round(r.duration / 60),
    road: majorRoad(r),
    roadSections: (r.legs || []).flatMap(leg => leg.steps || []).map(step => ({
      distance: step.distance, name: String(step.name || step.ref || "").trim().slice(0,120),
    })),
    geometry: Array.isArray(r.geometry?.coordinates) ? r.geometry.coordinates : [],
  });
  try {
    // Long intercity routes can make alternatives=true time out — retry once
    // with alternatives=false, then fall back to straight-line Haversine
    // distance (already computed by resolveRoute) on total failure.
    let raw = await fetchRoutes(3);
    if (!raw.length) raw = await fetchRoutes(false);
    return { routes: raw.slice(0, 3).map(toRoute) };
  } catch {
    return { routes: [] };
  }
}
