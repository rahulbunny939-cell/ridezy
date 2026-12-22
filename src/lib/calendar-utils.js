// Client-side helpers to sync a Ridezy ride to Google Calendar or a native .ics file.

const toCalendarDate = (dateStr, timeStr) => {
  // dateStr: YYYY-MM-DD, timeStr: HH:MM (24h) — interpreted in the user's local zone.
  const [y, m, d] = (dateStr || "").split("-").map(Number);
  const [hh, mm] = (timeStr || "09:00").split(":").map(Number);
  const start = new Date(y, (m || 1) - 1, d || 1, hh || 9, mm || 0, 0);
  if (Number.isNaN(start.getTime())) return null;
  return start;
};

const pad = (n) => String(n).padStart(2, "0");
const toICS = (date) =>
  `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(
    date.getUTCHours(),
  )}${pad(date.getUTCMinutes())}00Z`;

const googleDate = (date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function buildGoogleCalendarLink(ride, pickupJunction = "", coRiderName = "") {
  const start = toCalendarDate(ride.date, ride.departure_time);
  if (!start) return "";
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const text = `Ridezy: ${ride.from_location} → ${ride.to_location}`;
  const details = [
    `Ridezy ${ride.vehicle_type} pool with ${ride.driver_name || coRiderName || "your co-rider"}.`,
    pickupJunction ? `Pickup: ${pickupJunction}` : "",
    coRiderName ? `Co-rider: ${coRiderName}` : "",
    `Direct fare: ₹${ride.price_per_seat}`,
  ]
    .filter(Boolean)
    .join("\n");
  const location = pickupJunction || `${ride.from_location} → ${ride.to_location}`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text,
    dates: `${googleDate(start)}/${googleDate(end)}`,
    details,
    location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildIcsContent(ride, pickupJunction = "", coRiderName = "") {
  const start = toCalendarDate(ride.date, ride.departure_time);
  if (!start) return "";
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const uid = `ridezy-${ride.id || Date.now()}@ridezy.app`;
  const location = pickupJunction || `${ride.from_location} → ${ride.to_location}`;
  const summary = `Ridezy: ${ride.from_location} → ${ride.to_location}`;
  const description = [
    `Ridezy ${ride.vehicle_type} pool with ${ride.driver_name || coRiderName || "your co-rider"}.`,
    pickupJunction ? `Pickup: ${pickupJunction}` : "",
    coRiderName ? `Co-rider: ${coRiderName}` : "",
    `Direct fare: ₹${ride.price_per_seat}`,
  ]
    .filter(Boolean)
    .join("\\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Ridezy//EN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${toICS(new Date())}`,
    `DTSTART:${toICS(start)}`,
    `DTEND:${toICS(end)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    `LOCATION:${location}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function downloadIcs(ride, pickupJunction = "", coRiderName = "") {
  const content = buildIcsContent(ride, pickupJunction, coRiderName);
  if (!content) return;
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ridezy-${(ride.from_location || "ride").replace(/\s+/g, "-")}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}