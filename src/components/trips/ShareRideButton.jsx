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
      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-emerald-200 hover:text-emerald-700"
    >
      <Share2 className="h-3.5 w-3.5" />
      Share Ride
    </button>
  );
}