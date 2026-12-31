import { CITY_LIMIT, haversineKm } from './city-limit.js';

// Approximate service areas, not municipal boundaries. Each row groups one metro.
const zones = {
  Hyderabad: [[17.405,78.47,20]],
  Bengaluru: [[12.97,77.59,21]],
  Mumbai: [[19.09,72.88,20],[18.94,72.83,8],[19.03,73.03,13],[19.22,72.98,10]],
  DelhiNCR: [[28.61,77.21,24],[28.46,77.03,13],[28.54,77.39,13],[28.41,77.31,11],[28.67,77.44,11]],
  Chennai: [[13.06,80.24,19]],
  Pune: [[18.52,73.85,17],[18.63,73.8,10]],
  Kolkata: [[22.57,88.36,17]],
  Ahmedabad: [[23.03,72.58,15]],
  Jaipur: [[26.91,75.79,15]],
  Surat: [[21.17,72.83,13]],
};

export function priceCategory({start_lat,start_lng,end_lat,end_lng}, km) {
  if (km > CITY_LIMIT) return 'Intercity';
  const inside = (areas, lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) &&
    areas.some(([a,b,r]) => haversineKm({lat,lng},{lat:a,lng:b}) <= r);
  return Object.values(zones).some(areas => inside(areas,start_lat,start_lng) && inside(areas,end_lat,end_lng))
    ? 'Metro' : 'Regional';
}
