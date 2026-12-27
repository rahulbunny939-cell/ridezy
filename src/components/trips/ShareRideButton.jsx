import { toast } from "sonner";
import { Share2 } from "lucide-react";
import { formatRideDate, formatTime } from "@/lib/format";

export default function ShareRideButton({ ride }) {
  const text = `Ridezy ${ride.vehicle_type} pool: ${ride.from_location} → ${ride.to_location} on ${formatRideDate(
    ride.date,
  )} at ${formatTime(ride.departure_time)}. ₹${ride.price_per_seat}/seat. Find it on Ridezy: ${window.location.origin}`;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "Ridezy ride", text });
      else {
        await navigator.clipboard?.writeText(text);
        toast.success("Ride details copied to clipboard.");
      }
    } catch {
      /* user cancelled the share sheet */
    }
  };
  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-rule bg-paper px-4 text-sm font-bold text-ink hover:border-jade hover:text-jade"
    >
      <Share2 className="h-3.5 w-3.5" />
      Share ride
    </button>
  );
}