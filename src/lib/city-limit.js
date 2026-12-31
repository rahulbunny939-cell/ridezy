export const CITY_LIMIT = 75;
export const WALK_LIMIT = 1000;

export const haversineKm = (a, b) => {
  if (!a || !b || Number.isNaN(a.lat) || Number.isNaN(b.lat)) return 0;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
};

export function checkCityRoute(data, route) {
  const { start_lat, start_lng, end_lat, end_lng } = data;
  if (![start_lat, start_lng, end_lat, end_lng].every(Number.isFinite)) return "no_route";
  const radius = haversineKm({ lat: start_lat, lng: start_lng }, { lat: end_lat, lng: end_lng });
  if (radius > CITY_LIMIT || Number(data.route_distance_km) > CITY_LIMIT || route?.distance_m > CITY_LIMIT * 1000)
    return "city_limit";
  if (!(route?.distance_m > 0)) return "no_route";
  return null;
}
