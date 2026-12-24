import { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Megaphone, Plus, SearchX } from "lucide-react";
import TripTypeToggle from "@/components/rides/TripTypeToggle";
import RideFilters, { EMPTY_FILTERS } from "@/components/rides/RideFilters";
import RideCard from "@/components/rides/RideCard";

import InviteBanner from "@/components/referral/InviteBanner";
import RideAlertButton from "@/components/rides/RideAlertButton";
import PillionRequestModal from "@/components/pillion/PillionRequestModal";
import { listRides, requestSeat } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";

export default function FeedPage() {
  const [search] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('ridezy-search')) || {}; }
    catch { return {}; }
  });
  useEffect(() => {try { sessionStorage.removeItem('ridezy-search'); } catch { /* optional */ }}, []);
  const [tripType, setTripType] = useState(search.mode === "intercity" ? "intercity" : "commute");
  const [filters, setFilters] = useState({...EMPTY_FILTERS, origin:search.origin,destination:search.destination, from: search.from || "", to: search.to || "", date: search.date || ""});
  const [pendingId, setPendingId] = useState(null);
  const [showPillionAlert, setShowPillionAlert] = useState(false);
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const fetchRides = useServerFn(listRides);
  const { data: rides = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["rides", tripType, filters],
    queryFn: () =>
      fetchRides({
        data: {
          trip_type: tripType,
          ...(tripType==='commute' && {origin:filters.origin,destination:filters.destination}),
          from: filters.from,
          to: filters.to,
          date: filters.date,
          vehicle_type: filters.vehicle,
          women_only: filters.womenOnly,
        },
      }),
  });

  const request = useServerFn(requestSeat);
  const mutation = useMutation({
    mutationFn: (vars) => request({ data: vars }),
    onMutate: (vars) => setPendingId(vars.ride_id),
    onSuccess: (res) => {
      if (res.status === "created") toast.success("Seat requested. The driver will confirm shortly.");
      else if (res.status === "exists") toast.info("You already have a request on this ride.");
      else if (res.status === "own") toast.info("This is your own ride.");
      else if (res.status === "verify") toast.error("Verify your mobile in Profile. Intercity and Women-Only rides also require Tier 2.");
      else if (res.status === "women_only") toast.error("This is a women-only ride.");
      else if (res.status === "full") toast.error("This section just filled up. Choose different stops.");
      else if (res.status === "invalid_stops") toast.error("Review your stops and fare before requesting again.");
      else toast.error("This ride is no longer available.");
      queryClient.invalidateQueries({ queryKey: ["rides"] });
    },
    onError: () => toast.error("Could not send the request. Please try again."),
    onSettled: () => setPendingId(null),
  });

  return (
    <>
      <section className="rz-page-head rz-feed-head">
        <div><p>Find a ride</p><h1>Where are you going?</h1>
        <TripTypeToggle value={tripType} onChange={setTripType} /></div>
        <img src="/commute.png" alt=""/>
      </section>

      <div className="mt-5 md:mt-6">
        <RideFilters filters={filters} onChange={setFilters} />
        {tripType==="commute" && <p className="mt-2 px-2 text-xs text-emerald-800">
          {filters.origin && filters.destination ? "Matching rides with up to 800 m of walking at each end." : "Choose both locations from suggestions or the map to match part of a route."}
        </p>}

        
      </div>

      <div className="mt-7 flex items-end justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg font-semibold tracking-tight text-slate-900 md:text-xl">
            {isLoading ? "Finding rides…" : `${rides.length} ${rides.length === 1 ? "ride" : "rides"} available`}
          </h2>
          <p className="mt-1 text-[12.5px] text-slate-500">
            {tripType === "commute" ? "Office / city commute" : "Intercity travel"}
            {filters.womenOnly ? " · women-only" : ""}
          </p>
        </div>
        <Link
          to="/offer"
          className="hidden items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-700 sm:inline-flex"
        >
          <Plus className="h-3.5 w-3.5" />
          Offer a ride
        </Link>
      </div>

      {isError ? <button type="button" onClick={()=>refetch()} className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">Could not check routes. Tap to retry.</button> : isLoading ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-[24px] border border-slate-200/70 bg-white/70" />
          ))}
        </div>
      ) : rides.length > 0 ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {[...rides].sort((a,b) => Number(b.id === search.rideId) - Number(a.id === search.rideId)).map((ride) => (
            <RideCard
              key={ride.id}
              ride={ride}
              matchFrom={filters.from} matchTo={filters.to}
              onRequest={(r, choice) => mutation.mutate({ ride_id: r.id, ...(typeof choice === "string" ? {pickup_junction:choice} : choice) })}
              requesting={pendingId === ride.id}
            />
          ))}
        </div>
      ) : (
        <div className="mt-4 rounded-[24px] border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100">
            <SearchX className="h-5 w-5 text-slate-400" />
          </span>
          <p className="mt-4 font-heading text-[15px] font-semibold text-slate-800">No rides match these filters yet</p>
          <p className="mx-auto mt-1 max-w-xs text-[12.5px] leading-relaxed text-slate-500">
            Try a nearby locality, clear the date, or be the first to offer this route.
          </p>
          <Link
            to="/offer"
            className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-emerald-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Offer a ride
          </Link>
          {filters.from && filters.to && filters.date && (
            <button
              type="button"
              onClick={() => setShowPillionAlert(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-emerald-800"
            >
              <Megaphone className="h-3.5 w-3.5" />
              Alert Nearby Verified Hosts on This Route
            </button>
          )}
          <RideAlertButton filters={filters} onShowAll={() => setFilters(EMPTY_FILTERS)} />
        </div>
      )}

      <InviteBanner userId={user?.id} />
      <footer className="mt-10 border-t border-slate-200 pt-5 text-center">
        <Link
          to="/profile"
          className="text-[11.5px] font-semibold text-slate-500 transition-colors hover:text-emerald-700"
        >
          Help & Support / Contact Us
        </Link>
      </footer>

      {showPillionAlert && (
        <PillionRequestModal
          prefill={{
            from_location: filters.from,
            to_location: filters.to,
            date: filters.date,
            departure_time: "",
            pickup_junction: filters.from,
          }}
          onClose={() => setShowPillionAlert(false)}
        />
      )}
    </>
  );
}