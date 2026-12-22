import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { TrendingDown, X } from "lucide-react";
import { requestReduction } from "@/lib/server-fns";

export default function ReductionRequestModal({ booking, onClose }) {
  const posted = Number(booking.price_per_seat) || 0;
  const dist = Number(booking.route_distance_km) || 0;
  const floor = Math.max(
    Math.round(posted * 0.72),
    Math.round(dist * (booking.vehicle_type === "Car" ? 3.5 : 2.5)),
  );
  const [amount, setAmount] = useState(floor);
  const request = useServerFn(requestReduction);
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (vars) => request({ data: vars }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success(`Request sent for ₹${res.requested}. Auto-expires in 15 minutes.`);
        queryClient.invalidateQueries({ queryKey: ["reductions"] });
        queryClient.invalidateQueries({ queryKey: ["my-trips"] });
        onClose();
      } else if (res.reason === "pillion_cap") {
        toast.error("You've used all 6 reduction requests this month.");
      } else if (res.reason === "exists") {
        toast.error("You already have a pending reduction request for this ride.");
      } else if (res.reason === "not_flexible") {
        toast.error("This host doesn't accept ride-share reductions.");
      } else toast.error("Could not send the request.");
    },
    onError: () => toast.error("Could not send the request."),
  });

  const pills = [];
  if (posted > floor) {
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const a = Math.round(floor + ((posted - floor) * i) / steps);
      if (!pills.includes(a) && a >= floor && a <= posted) pills.push(a);
    }
  } else {
    pills.push(posted);
  }

  const submit = (e) => {
    e.preventDefault();
    mutation.mutate({ booking_id: booking.id, requested_amount: amount });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-emerald-600/50 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
              <TrendingDown className="h-5 w-5" />
            </span>
            <div>
              <h3 className="font-heading text-[16px] font-semibold text-slate-900">Request ride-share reduction</h3>
              <p className="text-[11.5px] text-slate-500">
                {booking.from_location} → {booking.to_location}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-[12px] text-slate-600">
          <p>
            Host's posted fuel share: <span className="font-heading font-semibold text-slate-900">₹{posted}</span>
          </p>
          <p>
            Minimum suggested: <span className="font-heading font-semibold text-emerald-700">₹{floor}</span>
          </p>
        </div>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {pills.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setAmount(p)}
                className={`rounded-full px-4 py-2 text-[12px] font-semibold transition-all ${
                  amount === p ? "bg-emerald-700 text-white" : "border border-slate-200 bg-white text-slate-700 hover:border-emerald-200"
                }`}
              >
                ₹{p}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">
            Pick an amount between the minimum (₹{floor}) and the posted share (₹{posted}). One request per ride, up to 6 per month, auto-expires in 15 minutes.
          </p>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="w-full rounded-2xl bg-emerald-600 py-3.5 font-heading text-[14px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            {mutation.isPending ? "Sending…" : `Request ₹${amount}`}
          </button>
        </form>
      </div>
    </div>
  );
}