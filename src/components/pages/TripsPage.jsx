import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Pause, Play, Plus, Route as RouteIcon } from "lucide-react";
import {
  getMyTrips,
  respondToBooking,
  markLateFee,
  leaveWithoutPillion,
  settlePayment,
  cancelBooking,
  setRecurringPaused,
  startRide,
  endRide,
  getReductions,
  getHostRidePlan,
  respondReduction,
} from "@/lib/server-fns";
import OfferedRideCard from "@/components/trips/OfferedRideCard";
import BookedRideCard from "@/components/trips/BookedRideCard";
import WeeklyTripStrip from "@/components/trips/WeeklyTripStrip";
import TripRoleTabs from "@/components/trips/TripRoleTabs";

export default function TripsPage() {
  const [respondingId, setRespondingId] = useState(null);
  const [actingId, setActingId] = useState(null);
  const queryClient = useQueryClient();
  const fetchTrips = useServerFn(getMyTrips);
  const { data, isLoading } = useQuery({
    queryKey: ["my-trips"],
    queryFn: () => fetchTrips({ data: {} }),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const reductionsFn = useServerFn(getReductions);
  const { data: reductionsData } = useQuery({
    queryKey: ["reductions"],
    queryFn: () => reductionsFn({ data: {} }),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const planFn = useServerFn(getHostRidePlan);
  const { data: planData } = useQuery({
    queryKey: ["host-ride-plan"],
    queryFn: () => planFn({ data: {} }),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const respond = useServerFn(respondToBooking);
  const respondMutation = useMutation({
    mutationFn: (vars) => respond({ data: vars }),
    onMutate: (vars) => setRespondingId(vars.booking_id),
    onSuccess: (res, vars) => {
      if (res.ok) {
        toast.success(
          vars.action === "accept"
            ? "Seat confirmed. In-app chat and bridge calling are unlocked. The pillion was notified."
            : "Request declined.",
        );
        queryClient.invalidateQueries({ queryKey: ["my-trips"] });
        queryClient.invalidateQueries({ queryKey: ["rides"] });
        queryClient.invalidateQueries({ queryKey: ["notifications"] });
      } else if (res.reason === "full") toast.error("No seats left on this ride.");
      else toast.error("Could not update this request.");
    },
    onError: () => toast.error("Could not update this request."),
    onSettled: () => setRespondingId(null),
  });

  const lateFee = useServerFn(markLateFee);
  const lateFeeMutation = useMutation({
    mutationFn: (vars) => lateFee({ data: vars }),
    onMutate: (vars) => setActingId(vars.booking_id),
    onSuccess: (res) => {
      if (res.ok) toast.success("₹20 waiting adjustment added for this pillion.");
      else toast.error("Could not add the late fee.");
      queryClient.invalidateQueries({ queryKey: ["my-trips"] });
    },
    onError: () => toast.error("Could not add the late fee."),
    onSettled: () => setActingId(null),
  });

  const leave = useServerFn(leaveWithoutPillion);
  const leaveMutation = useMutation({
    mutationFn: (vars) => leave({ data: vars }),
    onMutate: (vars) => setActingId(vars.booking_id),
    onSuccess: (res) => {
      if (res.ok) toast.success("Marked as left without pillion. The seat is reopened.");
      else toast.error("Could not update this ride.");
      queryClient.invalidateankithQueries({ queryKey: ["my-trips"] });
      queryClient.invalidateQueries({ queryKey: ["rides"] });
    },
    onError: () => toast.error("Could not update this ride."),
    onSettled: () => setActingId(null),
  });

  const settle = useServerFn(settlePayment);
  const settleMutation = useMutation({
    mutationFn: (vars) => settle({ data: vars }),
    onMutate: (vars) => setActingId(vars.booking_id),
    onSuccess: (res, vars) => {
      if (res.ok) toast.success(vars.method === "cash" ? "Ride marked Paid & Settled." : "UPI payment recorded. Ride settled.");
      else if (res.reason === "not_accepted") toast.error("This ride is no longer active, so it can't be settled.");
      else if (res.reason === "missing") toast.error("This ride could not be found.");
      else if (res.reason === "forbidden") toast.error("You can only settle your own rides.");
      else toast.error("Could not settle this ride.");
      queryClient.invalidateQueries({ queryKey: ["my-trips"] });
    },
    onError: () => toast.error("Could not settle this ride."),
    onSettled: () => setActingId(null),
  });

  const cancel = useServerFn(cancelBooking);
  const cancelMutation = useMutation({
    mutationFn: (vars) => cancel({ data: vars }),
    onMutate: (vars) => setActingId(vars.booking_id),
    onSuccess: (res) => {
      if (res.ok) toast.success("Booking cancelled.");
      else toast.error("Could not cancel this booking.");
      queryClient.invalidateQueries({ queryKey: ["my-trips"] });
      queryClient.invalidateQueries({ queryKey: ["rides"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: () => toast.error("Could not cancel this booking."),
    onSettled: () => setActingId(null),
  });

  const pause = useServerFn(setRecurringPaused);
  const pauseMutation = useMutation({
    mutationFn: (vars) => pause({ data: vars }),
    onSuccess: (res, vars) => {
      toast.success(vars.paused ? "Planned rides paused. They're hidden from the feed." : "Planned rides resumed.");
      queryClient.invalidateQueries({ queryKey: ["my-trips"] });
      queryClient.invalidateQueries({ queryKey: ["rides"] });
    },
    onError: () => toast.error("Could not update planned rides."),
  });

  const start = useServerFn(startRide);
  const startMutation = useMutation({
    mutationFn: (vars) => start({ data: vars }),
    onMutate: (vars) => setActingId(vars.booking_id),
    onSuccess: (res) => {
      if (res.ok) toast.success("Ride started. Safe travels!");
      else if (res.reason === "wrong_pin") toast.error("Wrong Start PIN. Check with your driver.");
      else toast.error("Could not start the ride.");
      queryClient.invalidateQueries({ queryKey: ["my-trips"] });
    },
    onError: () => toast.error("Could not start the ride."),
    onSettled: () => setActingId(null),
  });

  const end = useServerFn(endRide);
  const endMutation = useMutation({
    mutationFn: (vars) => end({ data: vars }),
    onMutate: (vars) => setActingId(vars.booking_id),
    onSuccess: (res) => {
      if (res.ok) toast.success("Ride ended. Payment is now unlocked at drop-off.");
      else toast.error("Could not end the ride.");
      queryClient.invalidateQueries({ queryKey: ["my-trips"] });
    },
    onError: () => toast.error("Could not end the ride."),
    onSettled: () => setActingId(null),
  });

  const [reductionPendingId, setReductionPendingId] = useState(null);
  const respondRed = useServerFn(respondReduction);
  const respondReductionMutation = useMutation({
    mutationFn: (vars) => respondRed({ data: vars }),
    onMutate: (vars) => setReductionPendingId(vars.reduction_id),
    onSuccess: (res, vars) => {
      if (res.ok) toast.success(vars.action === "accept" ? "Reduction accepted. The co-rider's fare is updated." : "Reduction declined. The pillion was notified.");
      else if (res.reason === "host_cap") toast.error("You've accepted 4 reductions this month — your quota is full.");
      else if (res.reason === "expired") toast.error("This reduction request has expired.");
      else toast.error("Could not respond to this request.");
      queryClient.invalidateQueries({ queryKey: ["my-trips"] });
      queryClient.invalidateQueries({ queryKey: ["reductions"] });
      queryClient.invalidateQueries({ queryKey: ["host-ride-plan"] });
    },
    onError: () => toast.error("Could not respond to this request."),
    onSettled: () => setReductionPendingId(null),
  });

  const offered = data?.offered ?? [];
  const booked = data?.booked ?? [];
  const reductionsByBooking = Object.fromEntries((reductionsData?.incoming ?? []).map((r) => [r.booking_id, r]));
  const outgoingByBooking = Object.fromEntries((reductionsData?.outgoing ?? []).map((r) => [r.booking_id, r]));
  const plansByRide = Object.fromEntries((planData?.plans ?? []).map((p) => [p.ride_id, p]));
  const hostHasPhoto = Boolean(planData?.hasPhoto);
  const hasRecurring = Boolean(data?.hasRecurring);
  const recurringPaused = Boolean(data?.recurringPaused);
  const pendingCount = offered.reduce(
    (sum, item) => sum + item.requests.filter((r) => r.status === "pending").length,
    0,
  );
  const [period, setPeriod] = useState("All");
  const matches = (trip) => {
    if (period === 'All') return true;
    if (!trip) return false;
    const state = trip.ride_status || trip.status;
    if (['cancelled','canceled','rejected','declined'].some(status => [state,trip.status].includes(status))) return period === 'Cancelled';
    if (state === 'completed') return period === 'Completed';
    if (period === 'Upcoming') return trip.date >= new Date().toLocaleDateString('sv-SE');
    return false;
  };
  const shownOffers = offered.filter(item=>matches(item.ride));
  const shownBookings = booked.filter(matches);
  const [view, setView] = useState("hosting");
  const tripDates = [...offered.map((o) => o.ride?.date), ...booked.map((b) => b.date)].filter(Boolean);
  const bookedPending = booked.filter((b) => b.status === "pending").length;

  return (
    <div className="space-y-9">
      <div className="rz-page-head mb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-700">My trips</p>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight text-slate-900 md:text-[30px]">
          Your journeys
        </h1>
        <p className="mt-1.5 text-[13px] text-slate-500">
          {pendingCount > 0
            ? `${pendingCount} seat ${pendingCount === 1 ? "request needs" : "requests need"} your response.`
            : "Accept a request to unlock in-app chat and bridge calling."}
        </p>
      </div>

      {!isLoading && (
        <div className="space-y-4">
          <WeeklyTripStrip dates={tripDates} />
          <TripRoleTabs
            value={view}
            onChange={setView}
            ridingPending={bookedPending}
            hostingPending={pendingCount}
          />
          <div className="rz-period">{["All","Upcoming","Completed","Cancelled"].map(item=><button key={item} aria-pressed={period===item} onClick={()=>setPeriod(item)}>{item}</button>)}</div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4">
          <div className="h-40 animate-pulse rounded-[24px] border border-slate-200/70 bg-white/70" />
          <div className="h-40 animate-pulse rounded-[24px] border border-slate-200/70 bg-white/70" />
        </div>
      ) : (
        <>
          {view === "hosting" && (
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-heading text-[15px] font-semibold text-slate-900">Rides you're offering</h2>
                <div className="flex flex-wrap items-center gap-2">
                  {hasRecurring && (
                    <button
                      type="button"
                      onClick={() => pauseMutation.mutate({ paused: !recurringPaused })}
                      disabled={pauseMutation.isPending}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11.5px] font-semibold text-slate-700 transition-colors hover:border-emerald-200 hover:text-emerald-700 disabled:opacity-60"
                    >
                      {recurringPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                      {recurringPaused ? "Resume Planned Rides" : "Pause Planned Rides"}
                    </button>
                  )}
                  <Link
                    to="/offer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11.5px] font-semibold text-slate-700 transition-colors hover:border-emerald-200 hover:text-emerald-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New ride
                  </Link>
                </div>
              </div>
              {shownOffers.length === 0 && offered.length ? <EmptyCard text="No matching offers." /> : offered.length === 0 ? (
                <EmptyCard text="You haven't offered a ride yet. Publish one and riders on your route can request a seat." />
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {shownOffers.map(({ ride, requests }) => (
                    <OfferedRideCard
                      key={ride.id}
                      ride={ride}
                      requests={requests}
                      respondingId={respondingId}
                      actingId={actingId}
                      onRespond={(bookingId, action) => respondMutation.mutate({ booking_id: bookingId, action })}
                      onLateFee={(bookingId) => lateFeeMutation.mutate({ booking_id: bookingId })}
                      onLeave={(bookingId) => leaveMutation.mutate({ booking_id: bookingId })}
                      onSettle={(bookingId, method) => settleMutation.mutate({ booking_id: bookingId, method })}
                      onCancel={(bookingId) => cancelMutation.mutate({ booking_id: bookingId })}
                      onEnd={(bookingId) => endMutation.mutate({ booking_id: bookingId })}
                      plan={plansByRide[ride.id]}
                      hasPhoto={hostHasPhoto}
                      reductionsByBooking={reductionsByBooking}
                      onRespondReduction={(reductionId, action) => respondReductionMutation.mutate({ reduction_id: reductionId, action })}
                      reductionPendingId={reductionPendingId}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {view === "riding" && (
            <section>
              <h2 className="mb-3 font-heading text-[15px] font-semibold text-slate-900">Rides you've booked</h2>
              {shownBookings.length === 0 && booked.length ? <EmptyCard text="No matching bookings." /> : booked.length === 0 ? (
                <EmptyCard text="No booked rides yet. Find a car or bike pool heading your way and request a seat." showFind />
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {shownBookings.map((booking) => (
                    <BookedRideCard
                      key={booking.id}
                      booking={booking}
                      reduction={outgoingByBooking[booking.id]}
                      actingId={actingId}
                      onSettle={(bookingId, method) => settleMutation.mutate({ booking_id: bookingId, method })}
                      onCancel={(bookingId) => cancelMutation.mutate({ booking_id: bookingId })}
                      onStart={(bookingId, pin) => startMutation.mutate({ booking_id: bookingId, pin })}
                      onEnd={(bookingId) => endMutation.mutate({ booking_id: bookingId })}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

function EmptyCard({ text, showFind = false }) {
  return (
    <div className="rounded-[24px] border border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center">
      <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-slate-100">
        <RouteIcon className="h-5 w-5 text-slate-400" />
      </span>
      <p className="mx-auto mt-3 max-w-sm text-[12.5px] leading-relaxed text-slate-500">{text}</p>
      {showFind && (
        <Link
          to="/find"
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800"
        >
          Find a ride
        </Link>
      )}
    </div>
  );
}