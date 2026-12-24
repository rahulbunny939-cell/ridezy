import MeetingPoints from "./MeetingPoints";
import SegmentPicker from "./SegmentPicker";
import { matchStops } from "@/lib/ride-segments";
import { useState } from "react";
import { BadgeCheck, Bike, CalendarDays, Car, Clock, Route as RouteIcon, Users } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { formatRideDate, formatTime, initials, shortLocation } from "@/lib/format";
import FareBreakdownModal from "@/components/rides/FareBreakdownModal";
import TrustScore from "@/components/rides/TrustScore";
import ShareRideButton from "@/components/trips/ShareRideButton";
import { trackRideView } from "@/lib/server-fns";

export default function RideCard({ ride, onRequest, requesting = false, matchFrom, matchTo }) {
  const isBike = ride.vehicle_type === "Bike";
  const VehicleIcon = isBike ? Bike : Car;
  const matched = ride.match ?? matchStops(ride, matchFrom, matchTo);
  const seatsLeft = matched?.seats ?? Number(ride.available_seats ?? ride.seats_available ?? 0);
  const [showFare, setShowFare] = useState(false);
  const trackView = useServerFn(trackRideView);

  return (
    <article className="rz-ride group flex flex-col rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-[0_22px_45px_-28px_rgba(13,148,136,0.55)]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-600/10 font-heading text-sm font-semibold text-emerald-700">
            {initials(ride.driver_name)}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate font-heading text-[15px] font-semibold text-slate-900">{ride.driver_name}</p>
              {ride.driver_verified && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-600" />}
            </div>
            <p className="truncate text-[11.5px] text-slate-500">
              {ride.driver_verified ? "Verified commuter" : "Commuter"}
              {ride.driver_office ? ` · ${ride.driver_office}` : ""}
            </p>
            <TrustScore
              rating={ride.driver_rating}
              completedRides={ride.driver_completed_rides}
              lowCancellation={ride.driver_low_cancellation}
            />
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-heading text-xl font-semibold leading-none text-slate-900">₹{matched?.price ?? ride.price_per_seat}</p>
          <p className="mt-1 text-xs text-slate-500">{ride.match ? "Your section" : matched ? "Selected stops" : "Full route"} &middot; 100% to host</p>
          <span className="mt-1.5 inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-700 ring-1 ring-emerald-100">
            Paid directly to host
          </span>
        </div>
      </div>

      <div className="mt-5 flex gap-3">
        <div className="flex flex-col items-center pt-[7px]">
          <span className="h-2 w-2 rounded-full bg-emerald-500 ring-4 ring-emerald-500/15" />
          <span className="my-1 h-7 w-px bg-gradient-to-b from-emerald-300 to-slate-200" />
          <span className="h-2 w-2 rounded-full border-2 border-slate-300" />
        </div>
        <div className="min-w-0 flex-1 space-y-[18px]">
          <p className="truncate text-[13.5px] font-medium text-slate-800">{shortLocation(ride.match ? matchFrom : matched?.pickup ?? ride.from_location)}</p>
          <p className="truncate text-[13.5px] font-medium text-slate-800">{shortLocation(ride.match ? matchTo : matched?.drop ?? ride.to_location)}</p>
        </div>
      </div>

      {ride.match && <MeetingPoints meeting={ride.match}/>}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11.5px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
          {formatRideDate(ride.date)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-slate-400" />
          {ride.match && "Host leaves "}{formatTime(ride.departure_time)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <VehicleIcon className="h-3.5 w-3.5 text-slate-400" />
          {ride.vehicle_type} · {[ride.vehicle_color, ride.vehicle_model].filter(Boolean).join(" ")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-slate-400" />
          {seatsLeft} {seatsLeft === 1 ? "seat" : "seats"} left
        </span>
        {Number(ride.route_distance_km) > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <RouteIcon className="h-3.5 w-3.5 text-slate-400" />
            {matched ? (matched.metres / 1000).toFixed(1) : Number(ride.route_distance_km)} km
          </span>
        )}
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <ShareRideButton ride={ride} />
          {ride.women_only && (
            <span className="rounded-full bg-pink-50 px-2.5 py-1 text-[10.5px] font-medium text-pink-700 ring-1 ring-pink-100">
              Women-only
            </span>
          )}
          <span className="rounded-full bg-slate-50 px-2.5 py-1 text-[10.5px] font-medium text-slate-600 ring-1 ring-slate-200/70">
            {ride.trip_type === "intercity" ? "Intercity" : "City commute"}
          </span>
          {matchFrom &&
            (ride.route_landmarks || "").toLowerCase().includes(matchFrom.toLowerCase()) && (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10.5px] font-medium text-amber-700 ring-1 ring-amber-100">
                Along Host's Route
              </span>
            )}
          {ride.plan_type === "daily_commute" && (
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10.5px] font-medium text-emerald-700 ring-1 ring-emerald-100">
              Daily commute
            </span>
          )}
          {isBike && ride.helmet_option && (
            <span className="rounded-full bg-slate-50 px-2.5 py-1 text-[10.5px] font-medium text-slate-600 ring-1 ring-slate-200/70">
              {ride.helmet_option === "extra_helmet" ? "Extra helmet" : "Bring own helmet"}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            if (!ride.seats_available) return;
            trackView({ data: { ride_id: ride.id } }).catch(() => {});
            if(ride.auto_commute){
              if(!ride.match){document.querySelector(".rz-feed-head")?.scrollIntoView({behavior:"smooth"});return;}
              const {start,end,origin,destination,price}=ride.match;
              onRequest(ride,{pickup_index:start,drop_index:end,origin,destination,expected_price:price});
              return;
            }
            setShowFare(true);
          }}
          disabled={requesting || !ride.seats_available}
          className="rounded-full bg-emerald-600 px-4 py-2 text-[12.5px] font-semibold text-white transition-all duration-200 hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {!ride.seats_available ? "Full" : ride.auto_commute && !ride.match ? "Set locations" : ride.route_stops && !requesting ? "Choose stops" : requesting ? "Requesting…" : "Request Seat"}
        </button>
      </div>

      {showFare && ride.route_stops && <SegmentPicker ride={ride} initial={matched}
        requesting={requesting} onClose={() => setShowFare(false)}
        onConfirm={selection => { setShowFare(false); onRequest(ride,selection); }} />}
      {showFare && !ride.route_stops && (
        <FareBreakdownModal
          ride={ride}
          requesting={requesting}
          onClose={() => setShowFare(false)}
          onConfirm={(pickupJunction) => {
            setShowFare(false);
            onRequest?.(ride, pickupJunction);
          }}
        />
      )}
    </article>
  );
}