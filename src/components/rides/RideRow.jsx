import { BadgeCheck, Bike, Car } from "lucide-react";
import { formatRideDate, formatTime } from "@/lib/format";

export const seatText = (n) => (n > 0 ? `${n} ${n === 1 ? "seat" : "seats"} left` : "Full");

export function Trust({ ride }) {
  const rating = Number(ride.driver_rating) || 0;
  return <span className="inline-flex items-center gap-1.5">
    {rating > 0 ? <><span aria-hidden="true">★</span><span className="sr-only">Rated</span>{rating.toFixed(1)}</> : "New host"}
    {ride.driver_verified && <BadgeCheck size={17} role="img" aria-label="Verified" className="text-jade" />}
  </span>;
}

const place = (label) => String(label || "").split(",")[0];

// Dots are the walk and the solid line is the ride. 1 km, the most we match, fills a third.
const Walk = ({ metres }) => metres > 0 &&
  <i className="border-t-[5px] border-dotted border-ink" style={{ width: `${Math.min(metres, 1000) / 30}%` }} />;

export default function RideRow({ ride, trip, selected, requested, showDate, onSelect }) {
  const { match } = ride;
  const Icon = ride.vehicle_type === "Bike" ? Bike : Car;
  return (
    <button type="button" aria-pressed={selected} onClick={onSelect}
      className={`-mx-3.5 block w-[calc(100%+28px)] border-2 border-transparent border-t-rule px-3.5 py-[18px] text-left text-[15px] hover:bg-hover/60 md:mx-0 md:w-full md:px-[18px] ${selected ? "md:rounded-[18px] md:!border-leaf" : ""}`}>
      <span className="flex items-baseline justify-between gap-3 font-heading text-[23px] font-bold leading-tight tracking-[-.04em]">
        <span><span className="font-body text-[15px] font-medium tracking-normal text-hint">{showDate ? formatRideDate(ride.date) : "Leaves"} </span>{formatTime(ride.departure_time)}</span>
        <span className="text-right">&#8377;{trip.price}{ride.pricing_category && <small className="block font-body text-xs font-medium tracking-normal text-leaf">{ride.pricing_category} &middot; per seat</small>}</span>
      </span>
      <span className="mb-1.5 mt-4 flex items-center" aria-hidden="true">
        <Walk metres={match?.walkIn} /><b className="flex-1 border-t-[5px] border-leaf" />
        <Icon size={24} className="mx-1.5 shrink-0 text-jade" />
        <b className="flex-1 border-t-[5px] border-leaf" /><Walk metres={match?.walkOut} />
      </span>
      <span className="flex justify-between gap-5 text-hint">
        <span className="min-w-0 truncate">{match ? `Walk ${match.walkIn} m` : place(trip.pickup)}</span>
        <span className="min-w-0 truncate text-right">{match ? `Walk ${match.walkOut} m` : place(trip.drop)}</span>
      </span>
      <span className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-hint">
        <strong className="text-base text-ink">{ride.driver_name}</strong><Trust ride={ride} /><span>{seatText(trip.seats)}</span>
        {ride.women_only && <strong className="text-jade">Women only</strong>}
        {requested && <strong className="text-jade">Requested</strong>}
      </span>
    </button>
  );
}
