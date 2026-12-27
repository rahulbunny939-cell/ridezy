// Commute stops are named like "Main Road (2.35 km)"; the distance means nothing to a rider.
export const spotName = (label, other) => (/km along route$/.test(label || "") ? other : label?.replace(/ \([\d.]+ km\)$/, "") || other);
const mapLink = (p) => `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=18/${p.lat}/${p.lng}`;

export default function Leg({ name, note, point, label }) {
  return <li className="flex min-h-[54px] items-center gap-3 border-b border-rule py-1.5">
    <i className="h-3 w-3 shrink-0 rounded-full bg-sun" />
    <span className="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">{name}{note && <small className="block text-[15px] text-hint">{note}</small>}</span>
    {point && <a href={mapLink(point)} target="_blank" rel="noopener noreferrer" aria-label={`Open ${label} in maps`}
      className="flex min-h-11 items-center font-bold text-jade underline underline-offset-4">Map</a>}
  </li>;
}
