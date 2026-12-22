const service = "https://photon.komoot.io";
const cache = new Map();

export function placesFrom(features) {
  const seen = new Set();
  const results = [];
  for (const feature of features) {
    const p = feature.properties || {};
    const [lng, lat] = feature.geometry?.coordinates || [];
    if (p.countrycode?.toUpperCase() !== "IN" || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const name = p.name || p.street || p.locality;
    if (!name) continue;
    const parts = [name, p.locality || p.district, p.city || p.town || p.village || p.county, p.state];
    const label = [...new Set(parts.filter(Boolean))].join(", ").slice(0, 80).trim();
    if (seen.has(label)) continue;
    seen.add(label);
    results.push({ label, lat, lng });
  }
  return results;
}

export async function places({ query, point, zoom = 12, limit = 7, signal }) {
  const url = new URL(query ? "/api/" : "/reverse", service);
  const params = url.searchParams;
  params.set("limit", String(limit * 2));
  if (query) {
    params.set("q", query);
    params.set("countrycode", "IN");
    if (point) params.set("zoom", String(zoom));
  } else {
    params.set("radius", "3");
  }
  if (point) {
    params.set("lat", String(point.lat));
    params.set("lon", String(point.lng));
  }
  const hit = cache.get(url.href);
  if (hit && Date.now() - hit.time < 300000) return hit.items;
  const response = await fetch(url, { signal, referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error("Search unavailable");
  const items = placesFrom((await response.json()).features).slice(0, limit);
  if (cache.size >= 40) cache.delete(cache.keys().next().value);
  cache.set(url.href, { items, time: Date.now() });
  return items;
}

export function loadPlaces(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(data?.recent)) return data;
  } catch { /* Storage may be blocked. */ }
  return { recent: [] };
}

export function remember(list, item) {
  return [item, ...list.filter(entry => entry.label !== item.label)].slice(0, 6);
}
