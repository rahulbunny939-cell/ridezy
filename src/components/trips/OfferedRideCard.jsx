import { segmentQuote } from "@/lib/ride-segments";
import { useState } from "react";
import { BadgeCheck, Bike, CalendarDays, Car, Clock, Flag, HardHat, QrCode, ShieldAlert, Users, XCircle } from "lucide-react";
import { formatRideDate, formatTime, initials } from "@/lib/format";
import StatusPill from "@/components/trips/StatusPill";
import TripChat from "@/components/trips/TripChat";
import TrustScore from "@/components/rides/TrustScore";
import ReportBlockModal from "@/components/safety/ReportBlockModal";
import EmergencySosModal from "@/components/safety/EmergencySosModal";
import LiveRouteTracker from "@/components/trips/LiveRouteTracker";
import CalendarSync from "@/components/trips/CalendarSync";
import ShareRideButton from "@/components/trips/ShareRideButton";
import ReturnRideButton from "@/components/trips/ReturnRideButton";
import RideRating from "@/components/profile/RideRating";
import RidePlanCard from "@/components/trips/RidePlanCard";
import EditRideModal from "@/components/trips/EditRideModal";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import PillionsAlongRouteFeed from "@/components/pillions/PillionsAlongRouteFeed";

export default function OfferedRideCard({
  ride,
  requests = [],
  onRespond,
  respondingId,
  onLateFee,
  onLeave,
  onSettle,
  onCancel,
  onEnd,
  actingId,
  plan,
  hasPhoto,
  reductionsByBooking = {},
  onRespondReduction,
  reductionPendingId,
}) {
  const VehicleIcon = ride.vehicle_type === "Bike" ? Bike : Car;
  const seatsLeft = Number(ride.available_seats ?? ride.seats_available ?? 0);
  const [sosFor, setSosFor] = useState(null);
  const [reportFor, setReportFor] = useState(null);
  const [showEdit, setShowEdit] = useState(false);
  const [showPillions, setShowPillions] = useState(false);

  return (
    <article className="rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {requests.filter(r => r.status === "accepted").map(r => (
        <TripChat key={r.id} bookingId={r.id} rideId={ride.id} otherName={r.rider_name} />
      ))}
      {plan && (
        <div className="mb-4">
          <RidePlanCard plan={plan} hasPhoto={hasPhoto} onEdit={() => setShowEdit(true)} />
        </div>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-heading text-[14.5px] font-semibold text-slate-900">
            {ride.from_location} <span className="text-slate-300">→</span> {ride.to_location}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-100">
              On-Route Pickup Only
            </span>
            {ride.recurring && (
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-100">
                {ride.paused ? "Paused" : "Recurring"} · {ride.date}
              </span>
            )}
            {ride.plan_type === "daily_commute" && (
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-100">
                Daily commute
              </span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11.5px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
              {formatRideDate(ride.date)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {formatTime(ride.departure_time)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <VehicleIcon className="h-3.5 w-3.5 text-slate-400" />
              {ride.vehicle_type} · {[ride.vehicle_color, ride.vehicle_model].filter(Boolean).join(" ")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-slate-400" />
              {seatsLeft} of {ride.seats_total} seats left{ride.route_stops?.length > 2 ? " on available sections" : ""}
            </span>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-heading text-lg font-semibold leading-none text-slate-900">₹{ride.price_per_seat}</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-slate-400">direct fare</p>
        </div>
      </div>

      {ride.route_stops?.length > 2 && (
        <details className="rz-fare-summary mt-3 rounded-xl px-3 py-2 text-sm">
          <summary className="cursor-pointer py-1 font-semibold">Seats by section</summary>
          {ride.route_stops.slice(0,-1).map((stop,i) => {
            const leg = segmentQuote(ride,i,i+1);
            return <div key={i} className="flex items-center justify-between gap-2 border-t py-2 text-xs">
              <span>{stop.label} &rarr; {leg.drop}</span>
              <strong className="shrink-0">{leg.seats ? leg.seats + " left" : "Full"}</strong>
            </div>;
          })}
        </details>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <CalendarSync ride={ride} pickupJunction={ride.from_location} />
        <ShareRideButton ride={ride} />
        <ReturnRideButton ride={ride} />
        <button
          type="button"
          onClick={() => setShowPillions(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11.5px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
        >
          <Users className="h-3.5 w-3.5" />
          Pillions along your route
        </button>
      </div>

      <div className="mt-4 border-t border-slate-100 pt-4">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          Seat requests {requests.length ? `· ${requests.length}` : ""}
        </p>

        {requests.length === 0 ? (
          <p className="mt-2 text-[12px] text-slate-400">No requests yet. Your ride is visible to riders in the feed.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {requests.map((request) => {
              const settled = request.payment_status === "paid";
              return (
                <li key={request.id} className="rounded-2xl bg-slate-50/70 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white font-heading text-[11.5px] font-semibold text-emerald-700 ring-1 ring-slate-200">
                        {initials(request.rider_name)}
                      </span>
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-slate-800">
                          {request.rider_name}
                          {request.rider_verified && <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">{request.rider_office || "Commuter"}</p>
                        {request.pickup_junction && (
                          <p className="break-words text-xs font-medium text-emerald-700">{request.pickup_junction} &rarr; {request.to_location || ride.to_location} &middot; &#8377;{request.price_per_seat}</p>
                        )}
                        <div className="mt-1">
                          <TrustScore
                            rating={request.rider_rating}
                            completedRides={request.rider_completed_rides}
                            lowCancellation={request.rider_low_cancellation}
                          />
                        </div>
                      </div>
                    </div>
                    <StatusPill status={request.status} />
                  </div>

                  {request.status === "pending" && (
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => onRespond(request.id, "accept")}
                        disabled={respondingId === request.id}
                        className="flex-1 rounded-full bg-emerald-700 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
                      >
                        {respondingId === request.id ? "Saving…" : "Accept"}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespond(request.id, "decline")}
                        disabled={respondingId === request.id}
                        className="flex-1 rounded-full border border-slate-200 bg-white py-2 text-[12px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60"
                      >
                        Decline
                      </button>
                    </div>
                  )}

                  {request.status === "accepted" && (
                    <div className="mt-3 space-y-3">
                      {ride.vehicle_type === "Bike" && (
                        <p className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] leading-relaxed text-amber-800 ring-1 ring-amber-100">
                          <HardHat className="h-4 w-4 shrink-0" />
                          Helmet Check: carry a spare helmet for the pillion / pillion must wear a helmet. Helmets are mandatory.
                        </p>
                      )}
                      {request.start_pin && (
                        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[11.5px] font-medium text-emerald-800 ring-1 ring-emerald-100">
                          Start Ride PIN: <span className="font-heading text-[14px] font-bold tracking-[0.2em]">{request.start_pin}</span> — ask the pillion for this at pickup.
                        </p>
                      )}
                      <LiveRouteTracker
                        role="host"
                        booking={{ id: request.id, heading: request.heading }}
                        coords={{ start: { lat: ride.start_lat, lng: ride.start_lng }, end: { lat: ride.end_lat, lng: ride.end_lng } }}
                        pickupLabel={request.pickup_junction || ride.from_location}
                        dropLabel={request.to_location || ride.to_location}
                      />
                      {settled ? (
                        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[11.5px] font-medium text-emerald-800 ring-1 ring-emerald-100">
                          Paid & Settled{request.payment_method === "upi" ? " via UPI QR" : " in cash"}.
                        </p>
                      ) : (request.ride_status || "scheduled") === "completed" ? (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => onSettle(request.id, "upi")}
                            disabled={actingId === request.id}
                            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-emerald-700 px-3 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            UPI Received
                          </button>
                          <button
                            type="button"
                            onClick={() => onSettle(request.id, "cash")}
                            disabled={actingId === request.id}
                            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2 text-[12px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
                          >
                            Cash Collected (₹{Number(request.price_per_seat || 0) + (Number(request.late_fee) || 0)})
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-2">
                            {Number(request.late_fee) > 0 ? (
                              <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-[10.5px] font-semibold text-amber-700 ring-1 ring-amber-100">
                                Late fee ₹{request.late_fee} added
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onLateFee(request.id)}
                                disabled={actingId === request.id}
                                className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-60"
                              >
                                Pillion Late (over 10 mins) — Add ₹20 Late Fee
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onLeave(request.id)}
                              disabled={actingId === request.id}
                              className="inline-flex items-center rounded-full border border-rose-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60"
                            >
                              Leave Without Pillion
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => onEnd(request.id)}
                            disabled={actingId === request.id}
                            className="w-full rounded-full bg-emerald-700 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
                          >
                            {actingId === request.id ? "Ending…" : "End Ride / Reached Destination"}
                          </button>
                          <p className="text-[10.5px] text-slate-400">Cash collection unlocks at drop-off once you end the ride.</p>
                        </div>
                      )}
                      {(request.ride_status || "scheduled") === "completed" && (
                        <RideRating booking={request} otherName={request.rider_name} otherId={request.rider_id} role="host" />
                      )}
                      {reductionsByBooking[request.id] && reductionsByBooking[request.id].status === "pending" && (() => {
                        const red = reductionsByBooking[request.id];
                        const busy = reductionPendingId === red.id;
                        return (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                            <p className="text-[11.5px] leading-relaxed text-emerald-900">
                              <span className="font-semibold">{request.rider_name}</span> requested a ride-share reduction:{" "}
                              <span className="font-heading font-semibold">₹{red.requested_amount}</span>{" "}
                              (posted ₹{red.posted_amount}, minimum ₹{red.floor_amount}).
                            </p>
                            <div className="mt-2 flex gap-2">
                              <button
                                type="button"
                                onClick={() => onRespondReduction(red.id, "accept")}
                                disabled={busy}
                                className="flex-1 rounded-full bg-emerald-700 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
                              >
                                {busy ? "Saving…" : `Accept ₹${red.requested_amount}`}
                              </button>
                              <button
                                type="button"
                                onClick={() => onRespondReduction(red.id, "decline")}
                                disabled={busy}
                                className="flex-1 rounded-full border border-slate-200 bg-white py-1.5 text-[11.5px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60"
                              >
                                Decline
                              </button>
                            </div>
                            <p className="mt-1.5 text-[10.5px] text-slate-400">Auto-expires in 15 minutes. Max 4 accepted reductions per month.</p>
                          </div>
                        );
                      })()}
                      <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => onCancel(request.id)}
                          disabled={actingId === request.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel Booking
                        </button>
                        <button
                          type="button"
                          onClick={() => setReportFor(request)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
                        >
                          <Flag className="h-3.5 w-3.5" />
                          Report / Block
                        </button>
                        <button
                          type="button"
                          onClick={() => setSosFor(request)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-rose-700"
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Emergency SOS
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {reportFor && (
        <ReportBlockModal
          reportedUserId={reportFor.rider_id}
          reportedName={reportFor.rider_name}
          onClose={() => setReportFor(null)}
        />
      )}
      {sosFor && (
        <EmergencySosModal contactName={sosFor.rider_name} onClose={() => setSosFor(null)} />
      )}
      {showEdit && <EditRideModal ride={ride} onClose={() => setShowEdit(false)} />}
      <Dialog open={showPillions} onOpenChange={setShowPillions}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Pillions along your route</DialogTitle>
          </DialogHeader>
          <PillionsAlongRouteFeed ride={ride} />
        </DialogContent>
      </Dialog>
    </article>
  );
}