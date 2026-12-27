import { lazy, Suspense } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import RideRating from "@/components/profile/RideRating";
import Leg, { spotName } from "@/components/rides/Leg";
import { Trust } from "@/components/rides/RideRow";
import { Button } from "@/components/ui/button";
import { MoreActions } from "@/components/ui/more-actions";
import { PersonPhoto } from "@/components/ui/person-photo";
import { buildGoogleCalendarLink, downloadIcs } from "@/lib/calendar-utils";
import { formatRideDate, formatTime, shortLocation } from "@/lib/format";
import { reductionFloor } from "@/lib/ride-pricing";
import { sendChat } from "@/lib/server-fns";
import { fareOf, tripDay } from "@/lib/trip-view";
import TripChat from "./TripChat";
import { TripLine } from "./TripRow";
import { useTripAction } from "./use-trip-action";

const RideMap = lazy(() => import("@/components/rides/RideMap"));
const near = (n) => Math.round(n * 1e4) / 1e4;

const Plate = ({ number }) => (
  <span className="inline-flex overflow-hidden whitespace-nowrap rounded-[7px] border-2 border-[#102e29] bg-white font-heading text-[19px] font-bold leading-tight text-[#102e29] sm:text-[21px]">
    <small aria-hidden="true" className="flex items-end bg-[#1f4fa3] px-1 pb-1 font-body text-[9px] leading-none text-white">IND</small>
    <span className="px-2.5 py-1"><span className="sr-only">Number plate </span>{number}</span>
  </span>
);

const reductionNote = (r) => ({
  accepted: `Host agreed to ₹${r.agreed_amount || r.requested_amount}. Pay that at drop-off.`,
  declined: "Host kept the listed fare.",
  expired: "Your lower fare request ran out after 15 minutes.",
}[r.status] ?? `You asked to pay ₹${r.requested_amount}. The host has 15 minutes to answer.`);

export default function RiderDetails({ booking: b, view, photo, reduction, cancelling, onCancel, onOpen }) {
  const { busy, act } = useTripAction(b.id);
  const cache = useQueryClient();
  const send = useServerFn(sendChat);
  const accepted = b.status === "accepted", bike = b.vehicle_type === "Bike";
  const first = b.driver_name?.split(" ")[0] || "your host", fare = fareOf(b), meeting = b.meeting;
  const coords = [b.start_lat, b.start_lng, b.end_lat, b.end_lng].every((n) => typeof n === "number");
  const before = accepted && !view.completed && !view.riding;

  const pin = useMutation({
    mutationFn: async () => {
      const { coords: c } = await new Promise((yes, no) => navigator.geolocation.getCurrentPosition(yes, no, { enableHighAccuracy: true, timeout: 10000 }));
      const res = await send({ data: { booking_id: b.id, text: `I'm here: https://www.google.com/maps?q=${c.latitude.toFixed(5)},${c.longitude.toFixed(5)}` } });
      if (!res.ok) throw Error("Not sent");
    },
    onSuccess: () => { toast.success(`Your location was sent to ${first} in chat.`); cache.invalidateQueries({ queryKey: ["chat"] }); },
    onError: () => toast.error("Could not send your location. Allow location access and try again."),
  });

  async function share() {
    const text = `My Ridezy trip: ${b.from_location} to ${b.to_location}, ${formatRideDate(b.date)} at ${formatTime(b.departure_time)}, with ${b.driver_name}${b.number_plate ? ` (${[b.vehicle_color, b.vehicle_model].filter(Boolean).join(" ")}, ${b.number_plate})` : ""}.`;
    try {
      if (navigator.share) await navigator.share({ title: "My Ridezy trip", text });
      else { await navigator.clipboard.writeText(text); toast.success("Trip details copied."); }
    } catch (error) { if (error?.name !== "AbortError") toast.error("Could not share the trip."); }
  }

  return (
    <div className="p-5 text-base leading-normal text-ink md:p-6">
      <h2 aria-live="polite" className="pr-14 font-heading text-[26px] font-bold leading-tight tracking-[-.045em] [overflow-wrap:anywhere] md:pr-0">{view.title}</h2>
      <p className="mt-1.5 text-[15px] text-hint">{tripDay(b.date)}, {formatTime(b.departure_time)}</p>

      {view.when !== "off" && <>
        <TripLine at={(view.step / 3) * 100} bike={bike} />
        <p aria-hidden="true" className="flex justify-between text-sm text-hint"><span>Requested</span><span>Confirmed</span><span>Riding</span><span>Paid</span></p>
      </>}

      {view.coming && coords && <div className="-mx-5 mt-4 md:-mx-6">
        <Suspense fallback={<div className="h-[200px] bg-hover md:h-[230px]" />}>
          <RideMap from={{ lat: b.start_lat, lng: b.start_lng }} to={{ lat: b.end_lat, lng: b.end_lng }}
            host={typeof b.host_lat === "number" ? { lat: near(b.host_lat), lng: near(b.host_lng) } : null} />
        </Suspense>
      </div>}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <span className="flex min-w-0 flex-auto items-center gap-3">
          {accepted && <PersonPhoto name={b.driver_name} url={photo} />}
          <span className="min-w-0 text-[15px] text-hint"><strong className="block text-lg leading-tight text-ink [overflow-wrap:anywhere]">{b.driver_name}</strong><Trust ride={b} /></span>
        </span>
        <span className="shrink-0 text-right text-[15px] text-hint">
          {accepted && b.number_plate && <Plate number={b.number_plate} />}
          <span className="block">{[b.vehicle_color, b.vehicle_model].filter(Boolean).join(" ") || b.vehicle_type}</span>
        </span>
      </div>

      {accepted && b.driver_id && <TripChat bookingId={b.id} rideId={b.ride_id} otherName={b.driver_name} onSos={() => onOpen("sos", b)} />}

      {!view.completed && view.when !== "off" && <ol className="mt-3">
        <Leg name={meeting ? spotName(meeting.pick.label, b.pickup_junction) : shortLocation(b.pickup_junction || b.from_location)} label="pickup"
          point={meeting?.pick} note={meeting && `Walk ${meeting.walkIn} m`} />
        <Leg name={meeting ? spotName(meeting.exit.label, "Drop-off point") : shortLocation(b.to_location)} label="drop-off"
          point={meeting?.exit} note={meeting && `Then walk ${meeting.walkOut} m`} />
      </ol>}

      {!view.completed && view.when !== "off" && <p className="mt-4 flex items-baseline justify-between gap-3">
        <span className="text-hint">Pay the host directly</span><strong className="font-heading text-[26px] leading-none tracking-[-.045em]">₹{fare}</strong>
      </p>}
      {b.late_fee > 0 && <p className="mt-2 text-[15px] text-hint">Includes ₹{b.late_fee} for waiting more than 10 minutes.</p>}
      {accepted && reduction && !view.completed && <p className="mt-2 text-[15px] text-hint">{reductionNote(reduction)}</p>}

      {view.pay && <div className="mt-5 space-y-2">
        {b.upi_id && <Button type="button" variant="brand" size="xl" className="w-full" onClick={() => onOpen("qr", b)}>Show UPI QR</Button>}
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="quiet" size="xl" className="px-2 text-base" disabled={busy} onClick={() => act("upi", { title: `Sent ₹${fare} by UPI?`, note: `${first} will be asked to confirm it.`, yes: "Yes, I paid" })}>I paid by UPI</Button>
          <Button type="button" variant="quiet" size="xl" className="px-2 text-base" disabled={busy} onClick={() => act("cash", { title: `Gave ₹${fare} in cash?`, note: `${first} will be asked to confirm it.`, yes: "Yes, I paid" })}>I paid cash</Button>
        </div>
      </div>}
      {view.completed && <RideRating key={b.id} booking={b} otherName={first} role="rider" />}

      {view.pending && <>
        <Button type="button" variant="quiet" size="xl" className="mt-5 w-full text-base" onClick={() => onOpen("alert", b)}>Ask other hosts too</Button>
        <p className="mt-3 text-[15px] text-hint">Chat, calls and the number plate open when {first} accepts.</p>
        <button type="button" disabled={cancelling} className="mt-2 min-h-12 w-full font-bold text-wrong disabled:opacity-50" onClick={onCancel}>Cancel request</button>
      </>}
      {view.when === "off" && <Button asChild variant="brand" size="xl" className="mt-5 w-full"><Link to="/find">Find another ride</Link></Button>}

      {before && bike && <p className="mt-3 text-[15px] text-hint">Wear a helmet. {b.helmet_option === "extra_helmet" ? `${first} carries a spare.` : "Bring your own."}</p>}
      {before && meeting && <p className="mt-3 text-[15px] text-hint">Check both pins are safe places to stop.</p>}
      {view.pay && <p className="mt-3 text-[15px] text-hint">Settles by itself 24 hours after the ride unless {first} reports a problem.</p>}
      {b.payment_status === "disputed" && <p className="mt-3 text-[15px] text-hint">We'll check this payment and tell you both. <Link to="/profile" hash="help" className="font-bold text-jade underline underline-offset-4">Write to us</Link> if you have proof.</p>}
      {b.payment_status === "not_paid" && <p className="mt-3 text-[15px] text-hint">We checked, and ₹{fare} wasn&apos;t paid. Please pay {first} directly.</p>}

      {accepted && <MoreActions actions={[
        !view.completed && { text: "Share trip details", onClick: share },
        before && !view.stale && { text: pin.isPending ? "Sending your location…" : "Send my location in chat", onClick: () => pin.mutate(), disabled: pin.isPending },
        before && !reduction && b.allow_flexible && reductionFloor(b) < b.price_per_seat && { text: "Ask for a lower fare", onClick: () => onOpen("reduce", b) },
        before && !view.stale && { text: "Add to Google Calendar", href: buildGoogleCalendarLink(b, b.pickup_junction, b.driver_name) },
        before && !view.stale && { text: "Download calendar reminder", onClick: () => downloadIcs(b, b.pickup_junction, b.driver_name) },
        b.driver_id && { text: `Report or block ${first}`, onClick: () => onOpen("report", { id: b.driver_id, name: b.driver_name, booking: b.id }) },
        before && { text: "Cancel booking", danger: true, disabled: cancelling, onClick: onCancel },
      ]} />}
    </div>
  );
}
