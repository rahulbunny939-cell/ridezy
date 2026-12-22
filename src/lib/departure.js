// All Ridezy routes are in India. Use the same clock on the browser and UTC servers.
const clock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function indiaTime(now = new Date()) {
  const parts = Object.fromEntries(clock.formatToParts(now).map(({ type, value }) => [type, value]));
  return { date: [parts.year, parts.month, parts.day].join("-"), time: parts.hour + ":" + parts.minute };
}

export function earliestTime(date, now = new Date()) {
  const today = indiaTime(now).date;
  if (date > today) return "00:00";
  const next = indiaTime(new Date(now.getTime() + 60000));
  return date === today && next.date === today ? next.time : null;
}

export function canDepart(date, time, now = new Date()) {
  const first = earliestTime(date, now);
  return !!first && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) && time >= first;
}
