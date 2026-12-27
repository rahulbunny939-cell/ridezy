// 98765 43210
export const spacedPhone = (number) => number?.replace(/^(\d{5})(\d{5})$/, "$1 $2");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Deterministic formatting so server and client renders always match.
export function formatRideDate(value) {
  if (!value) return "";
  const [y, m, d] = String(value).split("-").map(Number);
  if (!y || !m || !d) return String(value);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${DAYS[dt.getUTCDay()]}, ${d} ${MONTHS[m - 1]}`;
}

export function formatTime(value) {
  if (!value) return "";
  const [hRaw, minRaw] = String(value).split(":");
  const h = Number(hRaw);
  if (Number.isNaN(h)) return String(value);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(minRaw || "00").padStart(2, "0")} ${suffix}`;
}

export function initials(name) {
  return String(name || "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const BLOAT_RE =
  /^\d{6}$|ward|municipal corporation|greater .+ municipal|mandal|zone|district|tehsil|taluk|circle|division|range|^india$|^(telangana|andhra pradesh|karnataka|maharashtra|tamil nadu|kerala|delhi|west bengal|gujarat|rajasthan|uttar pradesh|madhya pradesh|haryana|punjab|odisha|bihar|jharkhand|chhattisgarh|assam)$/i;

/**
 * Collapse a Nominatim display_name into a concise 2-part "Landmark / Area,
 * City" label by stripping Ward, Municipal Corporation, Mandal, District,
 * PIN codes and India. Coordinates are untouched (kept separately). Idempotent.
 */
export function shortLocation(label) {
  if (!label) return "";
  const parts = String(label)
    .split(",")
    .map((s) => stripWardPrefix(s.trim()))
    .filter(Boolean);
  if (!parts.length) return "";
  const clean = parts.filter((p) => !BLOAT_RE.test(p));
  if (!clean.length) return parts[0];
  if (clean.length === 1) return clean[0];
  return `${clean[0]}, ${clean[clean.length - 1]}`;
}

// Great-circle distance in km between two {lat, lng} points.
export function haversineKm(a, b) {
  if (!a || !b || Number.isNaN(a.lat) || Number.isNaN(b.lat)) return Infinity;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// Closest distance (km) from a point to any vertex of an OSRM polyline
// (array of [lng, lat] coordinates). Used for the "On Host's Route" badge.
export function pointToPolylineKm(point, polyline) {
  if (!point || !Array.isArray(polyline) || !polyline.length) return Infinity;
  let min = Infinity;
  for (const c of polyline) {
    const d = haversineKm(point, { lat: c[1], lng: c[0] });
    if (d < min) min = d;
  }
  return min;
}

// Strip a leading "Ward <number>" prefix from a locality label, e.g.
// "Ward 142 Addagutta" -> "Addagutta". Idempotent.
export function stripWardPrefix(label) {
  if (!label) return "";
  return String(label).replace(/^\s*ward\s+\d+\s+/i, "").trim();
}

// Generic city / district names that never appear as corridor pickup pills.
const GENERIC_CITIES = [
  "hyderabad", "secunderabad", "bengaluru", "bangalore", "mumbai", "delhi",
  "chennai", "pune", "kolkata", "calcutta", "ahmedabad", "jaipur", "lucknow",
  "kanpur", "nagpur", "indore", "bhopal", "patna", "surat", "visakhapatnam",
  "vijayawada", "warangal", "nashik", "coimbatore", "kochi",
];

// True when a cleaned locality label is just the overall city / district name.
export function isGenericCity(label) {
  const v = stripWardPrefix(label).toLowerCase().trim();
  return GENERIC_CITIES.includes(v);
}

// Trailing city/district token of a shortLocation() label, so pills matching
// the ride's own origin/destination city can be excluded too.
export function cityTokenOf(location) {
  const s = shortLocation(location || "");
  if (!s) return "";
  const parts = s.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  return parts[parts.length - 1] || "";
}

// Clean a waypoint / pickup-pill label: strip the Ward prefix and drop labels
// that are just a generic city or the ride's origin/destination city. Returns
// "" for excluded labels so callers can filter(Boolean).
export function cleanWaypointLabel(label, { excludeCities = [] } = {}) {
  const v = stripWardPrefix(label).trim();
  if (!v) return "";
  const low = v.toLowerCase();
  if (isGenericCity(v)) return "";
  if (excludeCities.some((c) => c && low === c.toLowerCase().trim())) return "";
  return v;
}