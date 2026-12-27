import { lazy, Suspense, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { PersonPhoto } from "@/components/ui/person-photo";
import { Button } from "@/components/ui/button";
import ShareRideButton from "@/components/trips/ShareRideButton";
import { formatRideDate, formatTime, shortLocation } from "@/lib/format";
import { segmentQuote } from "@/lib/ride-segments";
import { trackRideView } from "@/lib/server-fns";
import Leg, { spotName } from "./Leg";
import { seatText, Trust } from "./RideRow";

const RideMap = lazy(() => import("./RideMap"));
const SELECT = "mt-1.5 block h-[50px] w-full min-w-0 truncate rounded-[13px] border border-edge bg-paper px-2.5 text-base font-medium";

export default function RideDetails({ ride, trip, onRequest, requesting, requested, onSetPlaces, onChoosePickup }) {
  const { match } = ride;
  const stops = !match && !ride.auto_commute && ride.route_stops;
  const [start, setStart] = useState(trip.start ?? 0);
  const [end, setEnd] = useState(trip.end ?? (stops ? stops.length - 1 : 0));
  const quote = stops ? segmentQuote(ride, start, end) : null;
  const price = quote?.price ?? trip.price;
  const seats = quote?.seats ?? trip.seats;
  const trackView = useServerFn(trackRideView);
  const needsPlaces = ride.auto_commute && !match;
  const full = !ride.seats_available || (stops && !(quote?.seats > 0));
  const leaves = `${formatRideDate(ride.date)}, ${formatTime(ride.departure_time)}`;
  const ends = match ? { from: match.pick, to: match.exit, origin: match.origin, destination: match.destination }
    : [ride.start_lat, ride.start_lng, ride.end_lat, ride.end_lng].every((n) => typeof n === "number")
      ? { from: { lat: ride.start_lat, lng: ride.start_lng }, to: { lat: ride.end_lat, lng: ride.end_lng } } : null;
  const facts = [
    ride.driver_office,
    ride.driver_completed_rides > 0 && `${ride.driver_completed_rides} trips`,
    ride.driver_low_cancellation && Number(ride.driver_rating) > 0 && "Rarely cancels",
    trip.km > 0 && `${trip.km} km`,
    ride.women_only && "Women only",
    ride.vehicle_type === "Bike" && ride.helmet_option && (ride.helmet_option === "extra_helmet" ? "Extra helmet" : "Bring your own helmet"),
  ].filter(Boolean);

  function act() {
    if (!ride.seats_available) return;
    trackView({ data: { ride_id: ride.id } }).catch(() => {});
    if (needsPlaces) return onSetPlaces();
    if (match) return onRequest(ride, { pickup_index: match.start, drop_index: match.end, origin: match.origin, destination: match.destination, expected_price: match.price });
    if (stops) return onRequest(ride, { pickup_index: start, drop_index: end, expected_price: quote.price });
    onChoosePickup(ride);
  }

  return <>
    {ends && <Suspense fallback={<div className="h-[200px] bg-hover md:h-[230px]" />}><RideMap {...ends} /></Suspense>}
    <div className="p-5 text-base leading-normal text-ink">
      <div className="flex items-center gap-3">
        <PersonPhoto name={ride.driver_name} />
        <span className="min-w-0 flex-1 text-[15px] text-hint"><strong className="block text-lg leading-tight text-ink [overflow-wrap:anywhere]">{ride.driver_name}</strong><Trust ride={ride} /></span>
        <span className="max-w-[42%] text-right text-[15px] leading-snug text-hint">{[ride.vehicle_color, ride.vehicle_model].filter(Boolean).join(" ")}<br />{seatText(seats)}</span>
      </div>
      {facts.length > 0 && <p className="mt-3 flex flex-wrap gap-x-4 gap-y-0.5 text-[15px] text-hint">{facts.map((f) => <span key={f}>{f}</span>)}</p>}

      <p className="mt-3 font-bold">Host leaves {leaves}</p>

      {stops ? <>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm font-bold">
          <label className="min-w-0">Pickup
            <select className={SELECT} value={start} onChange={(e) => { const next = Number(e.target.value); setStart(next); if (next >= end) setEnd(next + 1); }}>
              {stops.slice(0, -1).map((p, i) => <option key={i} value={i}>{p.label}</option>)}
            </select>
          </label>
          <label className="min-w-0">Drop-off
            <select className={SELECT} value={end} onChange={(e) => setEnd(Number(e.target.value))}>
              {stops.map((p, i) => i > start && <option key={i} value={i}>{p.label}{segmentQuote(ride, start, i)?.seats > 0 ? "" : " (full)"}</option>)}
            </select>
          </label>
        </div>
      </> : <ol className="mt-1.5">
        <Leg name={match ? spotName(match.pick.label, "Pickup point") : shortLocation(ride.from_location)} label="pickup" point={match?.pick}
          note={match && `Walk ${match.walkIn} m`} />
        <Leg name={match ? spotName(match.exit.label, "Drop-off point") : shortLocation(ride.to_location)} label="drop-off" point={match?.exit}
          note={match && `Then walk ${match.walkOut} m`} />
      </ol>}
      {match && <p className="mt-3 text-sm text-hint">Check both pins are safe places to stop. The route shown is approximate.</p>}

      <div className="mb-3 mt-4 flex items-baseline justify-between gap-3" aria-live="polite">
        <span className="text-hint">{match || !ride.auto_commute ? "Pay the host directly" : "Full route"}</span>
        <strong className="font-heading text-[28px] leading-none tracking-[-.045em]">₹{price}</strong>
      </div>
      <Button type="button" variant="brand" size="xl" onClick={act} disabled={requesting || requested || full}
        className="w-full disabled:bg-leaf/10 disabled:text-jade disabled:opacity-100">
        {requested ? "Seat requested" : requesting ? "Requesting…" : full ? "Full" : needsPlaces ? "Set your places" : match || stops ? "Request seat" : "Choose pickup"}
      </Button>
      {requested && <p role="status" className="mt-2.5 text-center text-[15px] text-hint">{ride.driver_name?.split(" ")[0]} will accept or decline. See My trips.</p>}
      {needsPlaces && !full && <p className="mt-2.5 text-center text-[15px] text-hint">We need them to find your nearest pickup and price.</p>}
      <div className="mt-3.5 text-center"><ShareRideButton ride={ride} /></div>
    </div>
  </>;
}
