import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import PillionRequestModal from "@/components/pillion/PillionRequestModal";
import PillionsAlongRouteFeed from "@/components/pillions/PillionsAlongRouteFeed";
import UpiQrModal from "@/components/rides/UpiQrModal";
import EmergencySosModal from "@/components/safety/EmergencySosModal";
import ReportBlockModal from "@/components/safety/ReportBlockModal";
import EditRideModal from "@/components/trips/EditRideModal";
import HostDetails from "@/components/trips/HostDetails";
import LiveRouteTracker from "@/components/trips/LiveRouteTracker";
import ReductionRequestModal from "@/components/trips/ReductionRequestModal";
import RiderDetails from "@/components/trips/RiderDetails";
import TripRow from "@/components/trips/TripRow";
import WeeklySchedule from "@/components/trips/WeeklySchedule";
import { useTripAction } from "@/components/trips/use-trip-action";
import { Button } from "@/components/ui/button";
import { ask } from "@/components/ui/ask";
import { PickSelect } from "@/components/ui/pick-select";
import { Segments } from "@/components/ui/segments";
import { SidePanel } from "@/components/ui/side-panel";
import { usePhone } from "@/hooks/use-phone";
import { WEEKDAYS } from "@/lib/commute-week";
import { indiaTime } from "@/lib/departure";
import { formatRideDate, formatTime } from "@/lib/format";
import { cancelBooking, getMyTrips, getReductions, getRiderPhotos, respondReduction, respondToBooking } from "@/lib/server-fns";
import { fareOf, hostTrip, riderTrip, sortTrips, tripDay } from "@/lib/trip-view";

const daysText = (timetable) => {
  const days = WEEKDAYS.filter((d) => timetable[d]);
  const run = days.length > 2 && WEEKDAYS.indexOf(days.at(-1)) - WEEKDAYS.indexOf(days[0]) === days.length - 1;
  return run ? `${days[0]} to ${days.at(-1)}` : days.join(", ");
};

function PayQr({ booking, onClose }) {
  const { busy, act } = useTripAction(booking.id);
  return <UpiQrModal total={fareOf(booking)} paying={busy} upiId={booking.upi_id} driverName={booking.driver_name} onClose={onClose}
    onPaid={() => { act("upi"); onClose(); }} />;
}

export default function TripsPage() {
  const queryClient = useQueryClient();
  const refresh = (...keys) => { for (const key of keys) queryClient.invalidateQueries({ queryKey: [key] }); };
  const fetchTrips = useServerFn(getMyTrips);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["my-trips"],
    refetchInterval: 6000,
    refetchIntervalInBackground: true,
    queryFn: () => fetchTrips({ data: {} }),
    staleTime: 0,
    refetchOnMount: "always",
  });
  const reductionsFn = useServerFn(getReductions);
  // Fare requests run out after 15 minutes, so keep looking for new ones.
  const { data: reductions } = useQuery({
    queryKey: ["reductions"],
    refetchInterval: 20000,
    queryFn: () => reductionsFn({ data: {} }),
    staleTime: 0,
    refetchOnMount: "always",
  });

  // Photos of confirmed co-riders. Asked for again when someone new is confirmed, and before the links run out.
  const photosFn = useServerFn(getRiderPhotos);
  const confirmed = [...(data?.booked ?? []).map((b) => [b, b.driver_id]), ...(data?.offered ?? []).flatMap((o) => o.requests.map((r) => [r, r.rider_id]))]
    .filter(([b]) => b.status === "accepted" && b.ride_status !== "completed").map(([, id]) => id).sort().join();
  const { data: { photos } = { photos: {} } } = useQuery({
    queryKey: ["trip-photos", confirmed],
    queryFn: () => photosFn({ data: {} }),
    enabled: !!confirmed,
    staleTime: 30 * 60000,
    refetchInterval: 30 * 60000,
  });

  const respondFn = useServerFn(respondToBooking);
  const respond = useMutation({
    mutationFn: (vars) => respondFn({ data: vars }),
    onSuccess: (res, vars) => {
      if (res.ok) toast.success(vars.action === "accept" ? "Seat confirmed. You can chat and call now." : "Request declined.");
      else if (res.reason === "full") toast.error("No seats left on this ride.");
      else if (["unavailable", "closed"].includes(res.reason)) toast.error("This request can no longer be accepted.");
      else toast.error("Could not update this request.");
      refresh("my-trips", "rides", "notifications");
    },
    onError: () => toast.error("Could not update this request."),
  });
  const cancelFn = useServerFn(cancelBooking);
  const cancel = useMutation({
    mutationFn: (booking_id) => cancelFn({ data: { booking_id } }),
    onSuccess: (res) => {
      if (res.ok) toast.success("Booking cancelled.");
      else toast.error(res.reason === "in_progress" ? "The ride has started, so it can't be cancelled." : "Could not cancel this booking.");
      refresh("my-trips", "rides", "notifications");
    },
    onError: () => toast.error("Could not cancel this booking."),
  });
  const reduceFn = useServerFn(respondReduction);
  const reduce = useMutation({
    mutationFn: (vars) => reduceFn({ data: vars }),
    onSuccess: (res, vars) => {
      if (res.ok) toast.success(vars.action === "accept" ? "Lower fare agreed." : "Fare kept.");
      else if (res.reason === "host_cap") toast.error("You've already agreed to 4 lower fares this month.");
      else if (res.reason === "expired") toast.error("This request has run out.");
      else toast.error("Could not answer this request.");
      refresh("my-trips", "reductions");
    },
    onError: () => toast.error("Could not answer this request."),
  });
  const askCancel = async (id, title) => {
    if (await ask({ title, note: "It counts as your cancellation.", yes: "Cancel booking", no: "Keep booking", danger: true })) cancel.mutate(id);
  };

  const [role, setRole] = useState(null);
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);
  const [sheet, setSheet] = useState(false);
  const [modal, setModal] = useState(null);
  const phone = usePhone();
  const offered = data?.offered ?? [], booked = data?.booked ?? [], plans = data?.weeklyPlans ?? [];

  // A notification opens its own trip, and its chat.
  const [focus, setFocus] = useState(() => Object.fromEntries(new URLSearchParams(window.location.search)));
  useEffect(() => {
    const open = (e) => { setFocus(e.detail); queryClient.invalidateQueries({ queryKey: ["my-trips"] }); };
    window.addEventListener("ridezy-trip", open);
    return () => window.removeEventListener("ridezy-trip", open);
  }, [queryClient]);
  useEffect(() => {
    if (!focus.booking || !data) return;
    const riding = data.booked.some((b) => b.id === focus.booking);
    const hosted = data.offered.find((o) => o.requests.some((r) => r.id === focus.booking));
    if (!riding && !hosted) return;
    setFilter("all"); setRole(riding ? "riding" : "hosting"); setSelectedId(riding ? focus.booking : hosted.ride.id); setModal(null); setSheet(true);
    // Wait for the details to appear.
    const timer = setTimeout(() => {
      if (focus.panel === "chat") window.dispatchEvent(new CustomEvent("ridezy-chat", { detail: focus.booking }));
      setFocus({});
    }, 300);
    return () => clearTimeout(timer);
  }, [focus, data]);

  const view = role ?? (!booked.length && (offered.length || plans.length) ? "hosting" : "riding");
  const hosting = view === "hosting";
  const hosted = offered.map((o) => ({ id: o.ride.id, ...o, date: o.ride.date, time: o.ride.departure_time, view: hostTrip(o.ride, o.requests) }));
  const ridden = booked.map((booking) => ({ id: booking.id, booking, date: booking.date, time: booking.departure_time, view: riderTrip(booking) }));
  const waiting = (trips) => trips.filter((t) => t.view.need).length;
  const trips = sortTrips(hosting ? hosted : ridden).filter((t) => filter === "all" || t.view.when === filter);
  if (hosting && ["all", "up"].includes(filter)) {
    const past = trips.findIndex((t) => t.group === 3);
    trips.splice(past < 0 ? trips.length : past, 0, ...plans.map((plan) => ({ id: plan.id, plan })));
  }
  const current = trips.find((t) => t.id === selectedId) ?? trips[0];

  const row = (t) => {
    if (t.plan) {
      const times = [...new Set(Object.values(t.plan.timetable))];
      const next = offered.map((o) => o.ride).filter((r) => r.weekly_plan === t.plan.id && r.date >= indiaTime().date).map((r) => r.date).sort()[0];
      return { day: "Every week", time: times.length === 1 ? formatTime(times[0]) : "Different times", from: t.plan.origin, to: t.plan.destination, pos: 0,
        name: daysText(t.plan.timetable), status: t.plan.paused ? "Paused" : next ? `Next: ${formatRideDate(next)}` : "Weekly commute" };
    }
    const trip = t.ride ?? t.booking;
    return { day: tripDay(t.date), time: formatTime(t.time), price: t.ride ? trip.price_per_seat : fareOf(trip), from: trip.from_location, to: trip.to_location, bike: trip.vehicle_type === "Bike",
      name: t.ride ? t.view.people : trip.driver_name, status: t.view.status, need: t.view.need, pos: t.ride ? t.view.pos : t.view.completed ? 2 : t.view.riding ? 1 : 0 };
  };
  const rows = trips.map((t) => ({ id: t.id, ...row(t) }));
  const open = (kind, item) => setModal({ kind, item });
  const close = () => setModal(null);

  const details = current && (current.plan
    ? <WeeklySchedule key={current.id} plan={current.plan} offers={offered.filter((o) => o.ride.weekly_plan === current.id)} />
    : current.ride
      ? <HostDetails key={current.id} photos={photos} ride={current.ride} requests={current.requests} view={current.view} onOpen={open}
        reductions={Object.fromEntries((reductions?.incoming ?? []).map((r) => [r.booking_id, r]))}
        respondingId={respond.isPending ? respond.variables.booking_id : null} onRespond={(booking_id, action) => respond.mutate({ booking_id, action })}
        reducingId={reduce.isPending ? reduce.variables.reduction_id : null} onReduce={(reduction_id, action) => reduce.mutate({ reduction_id, action })}
        actingId={cancel.isPending ? cancel.variables : null} onCancel={(id, name) => askCancel(id, `Cancel ${name}'s booking?`)} />
      : <RiderDetails key={current.id} photo={photos[current.booking.driver_id]} booking={current.booking} view={current.view} onOpen={open} cancelling={cancel.isPending}
        reduction={reductions?.outgoing?.find((r) => r.booking_id === current.id)}
        onCancel={() => (current.view.pending ? cancel.mutate(current.id) : askCancel(current.id, "Cancel this booking?"))} />);
  const empty = filter !== "all" && (hosting ? offered.length || plans.length : booked.length)
    ? "No trips here." : hosting ? "Offer a ride and people on your route can ask for a seat." : "Find a car or bike going your way and ask for a seat.";
  const item = modal?.item;

  return (
    <div className="text-base leading-normal text-ink [&_:focus-visible]:outline-sun">
      <LiveRouteTracker offered={offered} booked={booked} />
      <div className="flex flex-wrap items-center justify-between gap-3.5">
        <h1 className="font-heading text-[28px] font-bold leading-tight tracking-[-.05em] md:text-4xl">My trips</h1>
        <Segments label="Your role" value={view} onChange={(next) => { setRole(next); setSelectedId(null); }} className="max-md:order-1 max-md:flex max-md:w-full"
          options={[["riding", "Riding", waiting(ridden)], ["hosting", "Hosting", waiting(hosted)]].map(([id, text, n]) =>
            [id, <span key={id} className="inline-flex items-center gap-2">{text}{n > 0 && <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-sun px-1.5 text-sm text-[#102e29]">{n}<span className="sr-only"> need you</span></span>}</span>])} />
        <PickSelect label="Show trips" value={filter} onChange={setFilter} options={[["all", "All trips"], ["up", "Upcoming"], ["done", "Completed"], ["off", "Cancelled"]]} />
      </div>

      <div className="mt-6 grid items-start gap-[clamp(24px,4vw,48px)] md:grid-cols-[minmax(0,1fr)_clamp(340px,40%,448px)]">
        <section aria-label="Trips" className="min-w-0">
          {isLoading ? <div role="status" aria-label="Loading trips">{[0, 1, 2].map((i) => <div key={i} className="h-[164px] animate-pulse border-t border-rule py-5"><div className="h-6 w-1/3 rounded bg-hover" /><div className="mt-5 h-1.5 rounded bg-hover" /><div className="mt-5 h-5 w-1/2 rounded bg-hover" /></div>)}</div>
            : isError && !data ? <div className="max-w-[440px] border-t border-rule py-6"><p className="mb-5 text-[17px] text-hint">Your trips didn&apos;t load.</p><Button type="button" variant="brand" size="xl" className="w-full" onClick={() => refetch()}>Try again</Button></div>
            : rows.length ? rows.map(({ id, day, ...r }, i) => <TripRow key={id} {...r} day={day !== rows[i - 1]?.day && day} selected={!phone && id === current.id}
              onSelect={() => { setSelectedId(id); setSheet(true); }} />)
            : <div className="max-w-[440px] border-t border-rule py-6">
              <p className="mb-5 text-[17px] text-hint">{empty}</p>
              <Button asChild variant="brand" size="xl" className="w-full">{hosting ? <Link to="/offer">Offer a ride</Link> : <Link to="/find">Find a ride</Link>}</Button>
            </div>}
        </section>
        {details && <SidePanel label="Trip details" title="Trip details" open={sheet && !modal} onOpenChange={setSheet}>{details}</SidePanel>}
      </div>

      {modal?.kind === "qr" && <PayQr booking={item} onClose={close} />}
      {modal?.kind === "sos" && <EmergencySosModal contactName={item.driver_name} onClose={close} />}
      {modal?.kind === "report" && <ReportBlockModal reportedUserId={item.id} reportedName={item.name} bookingId={item.booking} onClose={close} />}
      {modal?.kind === "edit" && <EditRideModal ride={item} onClose={close} />}
      {modal?.kind === "reduce" && <ReductionRequestModal booking={item} onClose={close} />}
      {modal?.kind === "alert" && <PillionRequestModal onClose={close}
        prefill={{ from_location: item.from_location, to_location: item.to_location, date: item.date, departure_time: item.departure_time, pickup_junction: item.pickup_junction }} />}
      {modal?.kind === "riders" && <PillionsAlongRouteFeed ride={item} onClose={close} />}
    </div>
  );
}
