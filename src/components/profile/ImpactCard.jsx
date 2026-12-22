import { Leaf, Share2, IndianRupee, Wind } from "lucide-react";
import { toast } from "sonner";

// "My Ridezy Impact" — compact eco-savings summary with a 1-tap share button.
export default function ImpactCard({ stats }) {
  if (!stats) return null;
  const rides = Number(stats.completedRides) || 0;
  const fuelSaved = Number(stats.fuelSaved) || 0;
  // ~0.21 kg CO2 per km shared (mid estimate for a car passenger-kilometre).
  const co2 = Math.round((Number(stats.totalDistanceKm) || 0) * 0.21);

  const share = async () => {
    const text = `My Ridezy Impact: ${rides} rides shared, ₹${fuelSaved} saved on fuel, ~${co2} kg CO2 avoided. Ride Together. Save Together. 🌿`;
    try {
      if (navigator.share) await navigator.share({ title: "My Ridezy Impact", text });
      else {
        await navigator.clipboard?.writeText(text);
        toast.success("Impact summary copied to clipboard.");
      }
    } catch {
      try {
        await navigator.clipboard?.writeText(text);
        toast.success("Impact summary copied to clipboard.");
      } catch {
        toast.error("Could not share your savings.");
      }
    }
  };

  const items = [
    { icon: IndianRupee, label: "₹ saved on fuel", value: `₹${fuelSaved}` },
    { icon: Leaf, label: "Rides shared", value: rides },
    { icon: Wind, label: "kg CO₂ saved", value: `~${co2}` },
  ];

  return (
    <section className="mb-5 overflow-hidden rounded-[24px] border border-emerald-200/70 bg-gradient-to-br from-emerald-50 to-emerald-50 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-[15px] font-semibold text-emerald-900">My Ridezy Impact</h2>
          <p className="mt-1 text-[11.5px] text-emerald-800/70">Your shared commutes, savings and carbon footprint avoided.</p>
        </div>
        <button
          type="button"
          onClick={share}
          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-800"
        >
          <Share2 className="h-3.5 w-3.5" />
          Share My Savings
        </button>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {items.map((it) => (
          <div key={it.label} className="rounded-2xl bg-white/70 p-3 text-center ring-1 ring-emerald-100">
            <it.icon className="mx-auto h-4 w-4 text-emerald-700" />
            <p className="mt-1.5 font-heading text-[16px] font-semibold text-slate-900">{it.value}</p>
            <p className="text-[10.5px] text-emerald-800/70">{it.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}