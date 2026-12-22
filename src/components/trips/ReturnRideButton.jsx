import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeftRight } from "lucide-react";
import { createReturnRide } from "@/lib/support-fns";

export default function ReturnRideButton({ ride, onDone }) {
  const fn = useServerFn(createReturnRide);
  const m = useMutation({
    mutationFn: () => fn({ data: { ride_id: ride.id } }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success("Return ride created. It's now visible to riders.");
        onDone?.();
      } else if (res.reason === "city_limit") toast.error("Return route exceeds 65 km. Offer it as Intercity.");
      else if (res.reason === "no_route") toast.error("Could not verify the return distance. Try again.");
      else toast.error("Could not create the return ride.");
    },
    onError: () => toast.error("Could not create the return ride."),
  });
  return (
    <button
      type="button"
      onClick={() => m.mutate()}
      disabled={m.isPending}
      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-emerald-200 hover:text-emerald-700 disabled:opacity-60"
    >
      <ArrowLeftRight className="h-3.5 w-3.5" />
      {m.isPending ? "Creating…" : "Create Return Ride"}
    </button>
  );
}