import { BadgeCheck } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import RideRating from "@/components/profile/RideRating";
import Leg, { spotName } from "@/components/rides/Leg";
import { Button } from "@/components/ui/button";
import { MoreActions } from "@/components/ui/more-actions";
import { PersonPhoto } from "@/components/ui/person-photo";
import { buildGoogleCalendarLink, downloadIcs } from "@/lib/calendar-utils";
import { indiaTime } from "@/lib/departure";
import { formatRideDate, formatTime, shortLocation } from "@/lib/format";
import { segmentQuote } from "@/lib/ride-segments";
import { shareText } from "@/lib/share";
import { createReturnRide } from "@/lib/support-fns";
import { fareOf, passengerStage, tripDay } from "@/lib/trip-view";
import TripChat from "./TripChat";
import { useTripAction } from "./use-trip-action";

const ENDED = { paid: "Paid", settling: "Settling by itself", disputed: "Payment problem reported. We'll check it and tell you both.", not_paid: "We checked, and this wasn't paid. Please sort it out directly.", declined: "Declined", cancelled: "Cancelled", absent: "Didn't come. Seat released." };

function Passenger({ ride, request: r, photo, past, reduction, responding, onRespond, reducing, onReduce, onOpen }) {
  const { busy, act } = useTripAction(r.id);
  const stage = passengerStage(r), first = r.rider_name?.split(" ")[0] || "Your rider", fare = fareOf(r);
  const { meeting } = r;
  const active = r.status === "accepted";
  const got = { title: `Did you get ₹${fare}?`, note: `This closes the payment from ${first}.`, yes: "Yes, I got it" };
  const missing = { title: `₹${fare} didn't arrive?`, note: "This stops the payment settling by itself.", yes: "Report it", danger: true };
  const [go, no] = {
    pending: past ? [null, ["Decline", () => onRespond("decline")]]
      : [[responding ? "Saving…" : "Accept", () => onRespond("accept")], ["Decline", () => onRespond("decline")]],
    accepted: [ride.date <= indiaTime().date && ["Start for pickup", () => act("heading", { title: `Set off to pick up ${first}?`, note: `${first} sees where you are until they board.`, yes: "Start for pickup" })]],
    coming: [[`${first} is on board`, () => act("board", { title: `Is ${first} on board?`, note: "This starts the ride.", yes: "Start the ride" })], [`${first} didn't come`, () => act("absent", { title: `${first} didn't come?`, note: "This frees their seat.", yes: "Release the seat", danger: true })]],
    riding: [["Complete ride", () => act("complete", { title: `Reached ${first}'s drop-off?`, note: `${first} is asked to pay you next.`, yes: "Complete ride" })]],
    unpaid: [[`I got ₹${fare}`, () => act("received", got)], ["Not paid", () => act("dispute", missing)]],
    reported: [[`I got ₹${fare}`, () => act("received", got)], ["Not paid", () => act("dispute", missing)]],
  }[stage] ?? [];
  return (
    <li className="border-t border-rule py-5 first:border-0 first:pt-1 last:pb-0">
      <div className="flex items-center gap-3">
        <PersonPhoto name={r.rider_name} url={photo} />
        <span className="min-w-0 flex-1 text-[15px] text-hint">
          <strong className="block text-lg leading-tight text-ink [overflow-wrap:anywhere]">{r.rider_name}</strong>
          <span className="flex flex-wrap items-center gap-x-2">
            {r.rider_rating > 0 ? `★ ${r.rider_rating.toFixed(1)}` : "New rider"}
            {r.rider_verified && <BadgeCheck size={17} role="img" aria-label="Verified" className="text-jade" />}
            {r.rider_office && <span>{r.rider_office}</span>}
          </span>
        </span>
        <strong className="font-heading text-[22px] leading-none tracking-[-.04em]">₹{fare}</strong>
      </div>

      {(active || stage === "pending") && (meeting ? <ol className="mt-1.5">
        <Leg name={spotName(meeting.pick.label, r.pickup_junction)} label={`${first}'s pickup`} point={meeting.pick} />
        <Leg name={spotName(meeting.exit.label, "Drop-off point")} label={`${first}'s drop-off`} point={meeting.exit} />
      </ol> : <p className="mt-2.5 text-[15px] text-hint">{shortLocation(r.pickup_junction || ride.from_location)} to {shortLocation(r.to_location || ride.to_location)}</p>)}
      {["accepted", "coming"].includes(stage) && ride.vehicle_type === "Bike" && <p className="mt-2 text-[15px] text-hint">Carry a spare helmet. {first} must wear one.</p>}
      {active && r.rider_id && <TripChat bookingId={r.id} rideId={ride.id} otherName={r.rider_name} onSos={() => onOpen("sos", { driver_name: r.rider_name })} />}

      {active && reduction?.status === "pending" && <div className="mt-3.5 rounded-[14px] bg-hover p-3.5">
        <strong>{first} asks to pay ₹{reduction.requested_amount}</strong>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button type="button" variant="quiet" size="xl" className="min-h-12 px-2 text-base" disabled={reducing} onClick={() => onReduce(reduction.id, "accept")}>Agree to ₹{reduction.requested_amount}</Button>
          <Button type="button" variant="quiet" size="xl" className="min-h-12 px-2 text-base" disabled={reducing} onClick={() => onReduce(reduction.id, "decline")}>Keep ₹{reduction.posted_amount}</Button>
        </div>
        <p className="mt-2 text-sm text-hint">Answer within 15 minutes. You can agree to 4 a month.</p>
      </div>}

      {stage === "reported" && <p className="mt-3 text-[15px] text-hint">{first} says ₹{fare} was paid {r.payment_method === "cash" ? "in cash" : "by UPI"}.</p>}
      {go && <Button type="button" variant="brand" size="xl" className="mt-3.5 w-full" disabled={busy || responding} onClick={go[1]}>{go[0]}</Button>}
      {no && <Button type="button" variant="quiet" size="xl" className="mt-2 w-full text-base" disabled={busy || responding} onClick={no[1]}>{no[0]}</Button>}
      {stage === "coming" && <p className="mt-3 text-[15px] text-hint">Keep Ridezy open so {first} can see you coming.</p>}
      {["unpaid", "reported"].includes(stage) && <p className="mt-3 text-[15px] text-hint">Settles by itself 24 hours after the ride unless you report it.</p>}
      {ENDED[stage] && <p className={`mt-3 font-bold ${stage === "paid" ? "text-jade" : "text-hint"}`}>{ENDED[stage]}</p>}
      {r.ride_status === "completed" && <RideRating booking={r} otherName={first} role="host" />}
    </li>
  );
}

const ORDER = ["pending", "coming", "riding", "accepted", "reported", "unpaid", "disputed", "not_paid", "settling", "paid"];
const rank = (r) => (ORDER.indexOf(passengerStage(r)) + 1 || 99);

export default function HostDetails({ ride, requests, view, photos, reductions, respondingId, onRespond, reducingId, onReduce, actingId, onCancel, onOpen }) {
  const cache = useQueryClient();
  const makeReturn = useServerFn(createReturnRide);
  const back = useMutation({
    mutationFn: () => makeReturn({ data: { ride_id: ride.id } }),
    onSuccess: (res) => {
      if (res.ok) { toast.success("Return ride created. Riders can see it now."); cache.invalidateQueries({ queryKey: ["my-trips"] }); }
      else if (res.reason === "city_limit") toast.error("The return is over 65 km. Offer it as Intercity.");
      else if (res.reason === "no_route") toast.error("Could not check the return distance. Try again.");
      else toast.error("Could not create the return ride.");
    },
    onError: () => toast.error("Could not create the return ride."),
  });
  const past = ride.date < indiaTime().date, open = !past && ride.status !== "closed";
  const sections = !ride.auto_commute && ride.route_stops?.length > 2 && ride.route_stops;
  const cancellable = requests.filter((r) => ["accepted", "coming"].includes(passengerStage(r)));

  const share = () => shareText(
    `Ridezy ${ride.vehicle_type} pool: ${ride.from_location} to ${ride.to_location} on ${formatRideDate(ride.date)} at ${formatTime(ride.departure_time)}. ₹${ride.price_per_seat} a seat. Find it on Ridezy: ${window.location.origin}`,
    "Ride details copied.",
  );

  return (
    <div className="p-5 text-base leading-normal text-ink md:p-6">
      <h2 aria-live="polite" className="pr-14 font-heading text-[26px] font-bold leading-tight tracking-[-.045em] [overflow-wrap:anywhere] md:pr-0">{view.title}</h2>
      <p className="mt-1.5 pr-14 text-[15px] text-hint md:pr-0">{tripDay(ride.date)}, {formatTime(ride.departure_time)}{open && `, ${view.free} of ${ride.seats_total} seats free`}{view.earned > 0 && `, ₹${view.earned} from riders`}</p>
      {requests.length ? <ul className="mt-4">{[...requests].sort((a, b) => rank(a) - rank(b)).map((r) => <Passenger key={r.id} ride={ride} request={r} photo={r.status === "accepted" && photos[r.rider_id]} past={past} reduction={reductions[r.id]}
        responding={respondingId === r.id} onRespond={(action) => onRespond(r.id, action)} reducing={reducingId === reductions[r.id]?.id} onReduce={onReduce} onOpen={onOpen} />)}</ul>
        : <p className="mt-4 text-hint">{open ? "Riders on your route can see this ride and ask for a seat." : "No one asked for a seat."}</p>}
      {open && !requests.length && <Button type="button" variant="brand" size="xl" className="mt-4 w-full" onClick={() => onOpen("riders", ride)}>Find riders on this route</Button>}

      {sections && <details className="mt-5 border-t border-rule">
        <summary className="flex min-h-[52px] cursor-pointer items-center font-bold">Seats by section</summary>
        {sections.slice(0, -1).map((stop, i) => {
          const leg = segmentQuote(ride, i, i + 1);
          return <p key={i} className="flex min-h-11 items-center justify-between gap-3 text-[15px]"><span className="min-w-0 text-hint">{stop.label} to {leg.drop}</span><strong className="shrink-0">{leg.seats ? `${leg.seats} left` : "Full"}</strong></p>;
        })}
      </details>}

      <MoreActions actions={[
        open && requests.length > 0 && { text: "Find riders on this route", onClick: () => onOpen("riders", ride) },
        open && { text: back.isPending ? "Creating the return trip…" : "Offer the return trip", onClick: () => back.mutate(), disabled: back.isPending },
        open && { text: "Share ride", onClick: share },
        open && { text: "Add to Google Calendar", href: buildGoogleCalendarLink(ride, ride.from_location) },
        open && { text: "Download calendar reminder", onClick: () => downloadIcs(ride, ride.from_location) },
        open && { text: "Edit ride", onClick: () => onOpen("edit", ride) },
        ...requests.filter((r) => r.status === "accepted" && r.rider_id).map((r) => ({ text: `Report or block ${r.rider_name}`, onClick: () => onOpen("report", { id: r.rider_id, name: r.rider_name, booking: r.id }) })),
        ...cancellable.map((r) => ({ text: `Cancel ${r.rider_name}'s booking`, danger: true, disabled: actingId === r.id, onClick: () => onCancel(r.id, r.rider_name) })),
      ]} />
    </div>
  );
}
