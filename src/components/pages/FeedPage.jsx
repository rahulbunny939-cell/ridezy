import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import RideFilters, { EMPTY_FILTERS } from "@/components/rides/RideFilters";
import RideRow from "@/components/rides/RideRow";
import RideDetails from "@/components/rides/RideDetails";
import FareBreakdownModal from "@/components/rides/FareBreakdownModal";
import InviteBanner from "@/components/referral/InviteBanner";
import PillionRequestModal from "@/components/pillion/PillionRequestModal";
import { Button } from "@/components/ui/button";
import { PickSelect } from "@/components/ui/pick-select";
import { Segments } from "@/components/ui/segments";
import { SidePanel } from "@/components/ui/side-panel";
import { usePhone } from "@/hooks/use-phone";
import { matchStops } from "@/lib/ride-segments";
import { offerAlerts } from "@/lib/ride-alerts";
import { listRides, requestSeat } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";

// What this rider would pay and ride: their own section when we know it, else the whole route.
function tripOf(ride, from, to) {
  const part = ride.match ?? matchStops(ride, from, to);
  return {
    start: part?.start, end: part?.end,
    price: part?.price ?? ride.price_per_seat,
    seats: part?.seats ?? Number(ride.available_seats ?? ride.seats_available ?? 0),
    pickup: part?.pickup ?? ride.from_location, drop: part?.drop ?? ride.to_location,
    km: part ? Number((part.metres / 1000).toFixed(1)) : Number(ride.route_distance_km) || 0,
  };
}

export default function FeedPage() {
  const [search] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('ridezy-search')) || {}; }
    catch { return {}; }
  });
  useEffect(() => {try { sessionStorage.removeItem('ridezy-search'); } catch { /* optional */ }}, []);
  const [tripType, setTripType] = useState(search.mode === "intercity" ? "intercity" : "commute");
  const [filters, setFilters] = useState({...EMPTY_FILTERS, origin:search.origin,destination:search.destination, from: search.from || "", to: search.to || "", date: search.date || "",
    vehicle: search.vehicle || EMPTY_FILTERS.vehicle, womenOnly: !!search.womenOnly });
  const [pendingId, setPendingId] = useState(null);
  const [showPillionAlert, setShowPillionAlert] = useState(false);
  const phone = usePhone();
  const [editing, setEditing] = useState(false);
  const [sort, setSort] = useState("best");
  const [selectedId, setSelectedId] = useState(search.rideId);
  const [sheet, setSheet] = useState(false);
  const [pickupRide, setPickupRide] = useState(null);
  const [requested, setRequested] = useState([]);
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
    onSuccess: (res, vars) => {
      if (res.status === "created" || res.status === "exists") setRequested((ids) => [...ids, vars.ride_id]);
      if (res.status === "created") { toast.success("Seat requested. The driver will confirm shortly."); offerAlerts("booked"); }
      else if (res.status === "exists") toast.info("You already have a request on this ride.");
      else if (res.status === "own") toast.info("This is your own ride.");
      else if (res.status === "verify") toast.error("Verify your phone in Profile first. Intercity and women-only rides also need a photo ID.");
      else if (res.status === "women_only") toast.error("This is a women-only ride.");
      else if (res.status === "full") toast.error("This section just filled up. Choose different stops.");
      else if (res.status === "invalid_stops") toast.error("Review your stops and fare before requesting again.");
      else toast.error("This ride is no longer available.");
      queryClient.invalidateQueries({ queryKey: ["rides"] });
    },
    onError: () => toast.error("Could not send the request. Please try again."),
    onSettled: () => setPendingId(null),
  });

  const list = rides.map((ride) => ({ ride, trip: tripOf(ride, filters.from, filters.to) }));
  const leaves = ({ ride }) => `${ride.date} ${ride.departure_time}`;
  if (sort === "time") list.sort((a, b) => leaves(a).localeCompare(leaves(b)));
  else if (sort === "price") list.sort((a, b) => a.trip.price - b.trip.price);
  else list.sort((a, b) => Number(b.ride.id === search.rideId) - Number(a.ride.id === search.rideId));
  const current = list.find(({ ride }) => ride.id === selectedId) ?? list[0];
  const narrowed = filters.vehicle !== "All" || filters.womenOnly;
  const canAsk = Boolean(filters.from && filters.to && filters.date);

  function setPlaces() {
    setSheet(false);
    setEditing(true);
    // Wait for the sheet to close and hand back focus.
    setTimeout(() => {
      document.getElementById("ride-search")?.scrollIntoView({ behavior: "smooth" });
      document.getElementById("ride-from")?.focus({ preventScroll: true });
    }, 250);
  }

  const details = current && <RideDetails key={`${current.ride.id} ${current.trip.start} ${current.trip.end}`} {...current}
    requesting={pendingId === current.ride.id} requested={requested.includes(current.ride.id)}
    onRequest={(ride, choice) => mutation.mutate({ ride_id: ride.id, ...choice })}
    onSetPlaces={setPlaces} onChoosePickup={(ride) => { setSheet(false); setPickupRide(ride); }} />;

  return (
    <div className="text-base leading-normal text-ink [&_:focus-visible]:outline-sun">
      <RideFilters tripType={tripType} onTripType={setTripType} filters={filters} onChange={setFilters} editing={editing} onEditing={setEditing} />

      <div className="mt-6 grid items-start gap-[clamp(24px,4vw,48px)] md:mt-9 md:grid-cols-[minmax(0,1fr)_clamp(330px,38%,428px)]">
        <section aria-label="Rides" className="min-w-0">
          <div className="mb-3.5 flex min-h-11 flex-wrap items-center justify-between gap-3">
            <h1 aria-live="polite" className="font-heading text-[clamp(25px,2.8vw,34px)] font-bold leading-tight tracking-[-.05em]">
              {isLoading ? "Finding rides…" : isError ? "Rides didn\u2019t load" : rides.length ? `${rides.length} ${rides.length === 1 ? "ride" : "rides"} ${filters.from || filters.to ? "your way" : "available"}` : "No rides match"}
            </h1>
            {rides.length > 1 && <PickSelect label="Sort rides" value={sort} onChange={setSort}
              options={[["best", rides.some((r) => r.match) ? "Least walking" : "Best match"], ["time", "Earliest"], ["price", "Lowest price"]]} />}
          </div>
          <div className="mb-4 flex flex-wrap gap-2.5">
            <Segments label="Vehicle" value={filters.vehicle} onChange={(vehicle) => setFilters({ ...filters, vehicle })} options={[["All", "All"], ["Car", "Car"], ["Bike", "Bike"]]} />
            <button type="button" aria-pressed={filters.womenOnly} onClick={() => setFilters({ ...filters, womenOnly: !filters.womenOnly })}
              className={`min-h-[52px] rounded-[13px] border px-4 text-[15px] font-bold ${filters.womenOnly ? "border-ink bg-ink text-paper" : "border-rule bg-paper"}`}>Women only</button>
          </div>

          {isError ? <div className="border-t border-rule py-6"><Button type="button" variant="brand" size="xl" className="w-full max-w-[440px]" onClick={() => refetch()}>Try again</Button></div>
            : isLoading ? <div aria-hidden="true">{[0, 1, 2].map((i) => <div key={i} className="h-[164px] animate-pulse border-t border-rule py-5"><div className="h-6 w-1/3 rounded bg-hover" /><div className="mt-5 h-1.5 rounded bg-hover" /><div className="mt-5 h-5 w-1/2 rounded bg-hover" /></div>)}</div>
            : list.length ? list.map(({ ride, trip }) => <RideRow key={ride.id} ride={ride} trip={trip} showDate={!filters.date}
              selected={!phone && ride.id === current.ride.id} requested={requested.includes(ride.id)}
              onSelect={() => { setSelectedId(ride.id); setSheet(true); }} />)
            : <div className="max-w-[440px] space-y-2.5 border-t border-rule py-6">
              <p className="pb-2.5 text-[17px] text-hint">{canAsk ? "Ask verified hosts who drive this way. They can offer you a seat." : "Add both places and a date, and you can ask hosts on that route for a seat."}</p>
              {filters.womenOnly && <p className="pb-2.5 text-[15px] text-hint">Women-only rides show once you&apos;re verified in <Link to="/profile" hash="verify" className="font-bold text-jade underline underline-offset-4">Profile</Link>.</p>}
              {canAsk && <Button type="button" variant="brand" size="xl" className="w-full" onClick={() => setShowPillionAlert(true)}>Ask hosts on this route</Button>}
              <Button type="button" variant="quiet" size="xl" className="w-full text-base" onClick={() => setFilters(narrowed ? { ...filters, vehicle: "All", womenOnly: false } : EMPTY_FILTERS)}>{narrowed ? "Clear filters" : "Show all rides"}</Button>
              <Button asChild variant="quiet" size="xl" className="w-full text-base"><Link to="/offer">Offer a ride instead</Link></Button>
            </div>}
        </section>

        {details && <SidePanel label="Ride details" title={`Ride with ${current.ride.driver_name}`} open={sheet} onOpenChange={setSheet}>{details}</SidePanel>}
      </div>

      {pickupRide && <FareBreakdownModal ride={pickupRide} requesting={pendingId === pickupRide.id} onClose={() => setPickupRide(null)}
        onConfirm={(pickup_junction) => { mutation.mutate({ ride_id: pickupRide.id, pickup_junction }); setPickupRide(null); }} />}

      <InviteBanner userId={user?.id} />
      <footer className="mt-10 border-t border-slate-200 pt-5 text-center">
        <Link
          to="/profile"
          hash="help"
          className="text-[11.5px] font-semibold text-slate-500 transition-colors hover:text-emerald-700"
        >
          Help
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
    </div>
  );
}