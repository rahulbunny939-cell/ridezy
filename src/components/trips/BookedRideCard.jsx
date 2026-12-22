import { reductionFloor } from "@/lib/ride-pricing";
import { useState } from "react";
import { BadgeCheck, Bike, CalendarDays, Car, Clock, Flag, HardHat, Link2, Lock, Megaphone, Play, QrCode, ShieldAlert, TrendingDown, XCircle } from "lucide-react";
import { toast } from "sonner";
import { formatRideDate, formatTime } from "@/lib/format";
import StatusPill from "@/components/trips/StatusPill";
import TripChat from "@/components/trips/TripChat";
import TrustScore from "@/components/rides/TrustScore";
import UpiQrModal from "@/components/rides/UpiQrModal";
import ReportBlockModal from "@/components/safety/ReportBlockModal";
import EmergencySosModal from "@/components/safety/EmergencySosModal";
import LiveRouteTracker from "@/components/trips/LiveRouteTracker";
import CalendarSync from "@/components/trips/CalendarSync";
import MeetupPin from "@/components/trips/MeetupPin";
import RideRating from "@/components/profile/RideRating";
import PillionRequestModal from "@/components/pillion/PillionRequestModal";
import ReductionRequestModal from "@/components/trips/ReductionRequestModal";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

export default function BookedRideCard({ booking, reduction, onSettle, onCancel, onStart, onEnd, actingId }) {
  const VehicleIcon = booking.vehicle_type === "Bike" ? Bike : Car;
  const [showQr, setShowQr] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [showAlert, setShowAlert] = useState(false);
  const [showReduction, setShowReduction] = useState(false);
  const accepted = booking.status === "accepted";
  const lateFee = Number(booking.late_fee) || 0;
  const total = Number(booking.price_per_seat || 0) + lateFee;
  const settled = booking.payment_status === "paid";
  const rideStatus = booking.ride_status || "scheduled";
  const canPay = accepted && (rideStatus === "completed" || settled);

  const shareLink = () => {
    const text = `Track my Ridezy trip: ${booking.from_location} → ${booking.to_location} on ${formatRideDate(booking.date)} at ${formatTime(booking.departure_time)}. ${window.location.origin}/trips`;
    navigator.clipboard?.writeText(text).then(
      () => toast.success("Live trip link copied to clipboard."),
      () => toast.error("Could not copy the link."),
    );
  };

  return (
    <article className="rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {accepted && <TripChat bookingId={booking.id} rideId={booking.ride_id} otherName={booking.driver_name} />}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-heading text-[14.5px] font-semibold text-slate-900">
            {booking.from_location} <span className="text-slate-300">→</span> {booking.to_location}
          </p>
          <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-100">
            On-Route Pickup Only
          </span>
          <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-slate-600">
            <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />
            {booking.driver_name}
          </p>
          {booking.pickup_junction && (
            <p className="text-[11px] text-emerald-700">{booking.segment_metres ? (booking.segment_metres / 1000).toFixed(1) + " km shared" : "Your pickup: " + booking.pickup_junction}</p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11.5px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
              {formatRideDate(booking.date)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {formatTime(booking.departure_time)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <VehicleIcon className="h-3.5 w-3.5 text-slate-400" />
              {booking.vehicle_type} · {[booking.vehicle_color, booking.vehicle_model].filter(Boolean).join(" ")}
            </span>
          </div>
          <div className="mt-2">
            <TrustScore
              rating={booking.driver_rating}
              completedRides={booking.driver_completed_rides}
              lowCancellation={booking.driver_low_cancellation}
            />
          </div>
        </div>
        <div className="shrink-0 space-y-1.5 text-right">
          <StatusPill status={booking.status} />
          <p className="font-heading text-[15px] font-semibold text-slate-900">₹{total}</p>
        </div>
      </div>

      {accepted && booking.number_plate && (
        <div className="mt-3 rounded-2xl bg-slate-50 px-3.5 py-2.5 ring-1 ring-slate-200">
          <p className="text-[11px] text-slate-500">
            Vehicle number plate: <span className="font-heading font-semibold tracking-wide text-slate-900">{booking.number_plate}</span>
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-slate-400">
            <Lock className="h-3 w-3" />
            Visible only to confirmed co-rider for safe pickup identification.
          </p>
        </div>
      )}

      {accepted && booking.start_pin && (
        <p className="mt-3 rounded-2xl bg-emerald-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-emerald-800 ring-1 ring-emerald-100">
          Start Ride PIN: <span className="font-heading text-[14px] font-bold tracking-[0.2em]">{booking.start_pin}</span> — your driver will ask for this at pickup.
        </p>
      )}

      {accepted && (
        <div className="mt-3">
          <LiveRouteTracker
            role="pillion"
            booking={{ id: booking.id }}
            coords={{ start: { lat: booking.start_lat, lng: booking.start_lng }, end: { lat: booking.end_lat, lng: booking.end_lng } }}
            pickupLabel={booking.pickup_junction || booking.from_location}
            dropLabel={booking.to_location}
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <CalendarSync ride={booking} pickupJunction={booking.pickup_junction} coRiderName={booking.driver_name} />
          </div>
          <div className="mt-2">
            <MeetupPin booking={booking} />
          </div>
        </div>
      )}

      {lateFee > 0 && (
        <p className="mt-3 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-800 ring-1 ring-amber-100">
          ₹{lateFee} waiting adjustment added by your host (delayed beyond the 10-min junction grace window). It's included in your total.
        </p>
      )}

      {accepted && booking.vehicle_type === "Bike" && (
        <p className="mt-3 flex items-center gap-2 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-800 ring-1 ring-amber-100">
          <HardHat className="h-4 w-4 shrink-0" />
          Helmet Check: Host carry a spare helmet / Pillion wear a helmet. Helmets are mandatory on every Ridezy bike ride.
        </p>
      )}

      {accepted && booking.allow_flexible && reductionFloor(booking) < booking.price_per_seat && rideStatus !== "completed" && !reduction && (
        <button
          type="button"
          onClick={() => setShowReduction(true)}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
        >
          <TrendingDown className="h-3.5 w-3.5" />
          Request Ride-Share Reduction
        </button>
      )}
      {reduction && (
        <p className={`mt-3 rounded-2xl px-3.5 py-2.5 text-[11.5px] leading-relaxed ring-1 ${
          reduction.status === "accepted"
            ? "bg-emerald-50 text-emerald-800 ring-emerald-100"
            : reduction.status === "declined"
              ? "bg-rose-50 text-rose-700 ring-rose-100"
              : reduction.status === "expired"
                ? "bg-slate-50 text-slate-500 ring-slate-200"
                : "bg-amber-50 text-amber-800 ring-amber-100"
        }`}>
          {reduction.status === "accepted"
            ? `Host accepted ₹${reduction.agreed_amount || reduction.requested_amount} — pay that amount at drop-off.`
            : reduction.status === "declined"
              ? "Host declined your reduction request. Book at the listed amount."
              : reduction.status === "expired"
                ? "Your reduction request expired (15-minute window)."
                : "Reduction request sent — waiting for the host to respond (auto-expires in 15 min)."}
        </p>
      )}

      {accepted && (
        <div className="mt-3 space-y-3">
          {settled ? (
            <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[11.5px] font-medium text-emerald-800 ring-1 ring-emerald-100">
              Paid & Settled{booking.payment_method === "upi" ? " via UPI QR" : " in cash"}. Have a safe ride!
            </p>
          ) : rideStatus === "completed" || rideStatus === "in_progress" ? (
            <div className="space-y-2">
              {rideStatus === "in_progress" && (
                <button
                  type="button"
                  onClick={() => onEnd(booking.id)}
                  disabled={actingId === booking.id}
                  className="w-full rounded-full bg-emerald-600 px-3 py-2.5 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                >
                  {actingId === booking.id ? "Ending…" : "End Ride / Reached Destination"}
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setShowQr(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-emerald-700 px-3 py-2.5 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  Pay via UPI
                </button>
                <button
                  type="button"
                  onClick={() => onSettle(booking.id, "cash")}
                  disabled={actingId === booking.id}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2.5 text-[12px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
                >
                  {actingId === booking.id ? "Settling…" : "Mark Cash Settled"}
                </button>
              </div>
              <p className="text-[10.5px] text-slate-400">Settle the fuel share with your host — cash or UPI at drop-off.</p>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">At pickup — enter Start PIN</p>
              <div className="flex items-center gap-2">
                <InputOTP maxLength={4} value={pin} onChange={(v) => setPin(v.replace(/\D/g, ""))} inputMode="numeric">
                  <InputOTPGroup className="gap-1.5">
                    <InputOTPSlot index={0} className="h-11 w-10 rounded-lg border border-slate-200 bg-white text-[15px] font-semibold text-slate-900 shadow-sm" />
                    <InputOTPSlot index={1} className="h-11 w-10 rounded-lg border border-slate-200 bg-white text-[15px] font-semibold text-slate-900 shadow-sm" />
                    <InputOTPSlot index={2} className="h-11 w-10 rounded-lg border border-slate-200 bg-white text-[15px] font-semibold text-slate-900 shadow-sm" />
                    <InputOTPSlot index={3} className="h-11 w-10 rounded-lg border border-slate-200 bg-white text-[15px] font-semibold text-slate-900 shadow-sm" />
                  </InputOTPGroup>
                </InputOTP>
                <button
                  type="button"
                  onClick={() => (pin.length < 4 ? toast.error("Enter the 4-digit Start PIN.") : onStart(booking.id, pin))}
                  disabled={actingId === booking.id}
                  className="flex-1 rounded-full bg-emerald-700 px-3 py-2.5 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
                >
                  <Play className="mr-1 inline h-3.5 w-3.5" />
                  {actingId === booking.id ? "Starting…" : "Start Ride"}
                </button>
              </div>
              <p className="text-[10.5px] text-slate-400">Payment unlocks at drop-off once you end the ride.</p>
            </div>
          )}
          {(rideStatus === "completed" || settled) && (
            <RideRating booking={booking} otherName={booking.driver_name} otherId={booking.driver_id} role="rider" />
          )}
        </div>
      )}

      {(accepted || booking.status === "pending") && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => onCancel(booking.id)}
            disabled={actingId === booking.id}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            <XCircle className="h-3.5 w-3.5" />
            Cancel Booking
          </button>
          {accepted && (
            <>
              <button
                type="button"
                onClick={shareLink}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
              >
                <Link2 className="h-3.5 w-3.5" />
                Share Live Trip Link
              </button>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
              >
                <Flag className="h-3.5 w-3.5" />
                Report / Block
              </button>
              <button
                type="button"
                onClick={() => setSosOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-rose-700"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Emergency SOS
              </button>
            </>
          )}
        </div>
      )}

      {booking.status === "pending" && (
        <div className="mt-4 space-y-2 rounded-2xl bg-amber-50/70 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-800 ring-1 ring-amber-100">
          <p>Waiting for {booking.driver_name} to accept. Chat, call options and the number plate unlock once confirmed.</p>
          <button
            type="button"
            onClick={() => setShowAlert(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-800"
          >
            <Megaphone className="h-3.5 w-3.5" />
            Alert Nearby Verified Hosts on This Route
          </button>
        </div>
      )}

      {booking.status === "declined" && (
        <p className="mt-4 rounded-2xl bg-rose-50/70 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-rose-700 ring-1 ring-rose-100">
          {booking.cancelled_by ? "This booking was cancelled." : "This driver couldn't take the request."} Try another ride on the same route.
        </p>
      )}

      {showQr && (
        <UpiQrModal
          total={total}
          paying={actingId === booking.id}
          upiId={booking.upi_id}
          driverName={booking.driver_name}
          onClose={() => setShowQr(false)}
          onPaid={() => { onSettle(booking.id, "upi"); setShowQr(false); }}
        />
      )}
      {reportOpen && (
        <ReportBlockModal
          reportedUserId={booking.driver_id}
          reportedName={booking.driver_name}
          onClose={() => setReportOpen(false)}
        />
      )}
      {sosOpen && (
        <EmergencySosModal contactName={booking.driver_name} onClose={() => setSosOpen(false)} />
      )}
      {showAlert && (
        <PillionRequestModal
          prefill={{
            from_location: booking.from_location,
            to_location: booking.to_location,
            date: booking.date,
            departure_time: booking.departure_time,
            pickup_junction: booking.pickup_junction,
          }}
          onClose={() => setShowAlert(false)}
        />
      )}
      {showReduction && (
        <ReductionRequestModal booking={booking} onClose={() => setShowReduction(false)} />
      )}
    </article>
  );
}