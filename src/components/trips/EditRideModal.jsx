import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateRide } from "@/lib/server-fns";

export default function EditRideModal({ ride, onClose }) {
  const [time, setTime] = useState(ride.departure_time || "");
  const [seats, setSeats] = useState(Number(ride.seats_available ?? 0));
  const update = useServerFn(updateRide);
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (vars) => update({ data: vars }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success("Ride updated.");
        queryClient.invalidateQueries({ queryKey: ["my-trips"] });
        queryClient.invalidateQueries({ queryKey: ["rides"] });
        onClose();
      } else toast.error("Could not update the ride.");
    },
    onError: () => toast.error("Could not update the ride."),
  });
  const submit = (e) => {
    e.preventDefault();
    mutation.mutate({ ride_id: ride.id, departure_time: time, seats_available: seats });
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-emerald-600/50 sm:items-center sm:p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-heading text-[16px] font-semibold text-slate-900">Edit ride</h3>
            <p className="text-[11.5px] text-slate-500">
              {ride.from_location} → {ride.to_location} · {ride.date}
            </p>
          </div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={submit} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">{ride.weekly_plan ? "Change time in Manage schedule" : "Departure time"}</Label>
            <Input
              disabled={!!ride.weekly_plan}
              value={time}
              onChange={(e) => setTime(e.target.value)}
              placeholder="e.g. 9:30 AM"
              className="h-11 rounded-xl border-slate-200 bg-white"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
              Available seats (of {ride.seats_total})
            </Label>
            <Input
              type="number"
              min="0"
              max={ride.seats_total}
              value={seats}
              onChange={(e) => setSeats(Number(e.target.value))}
              className="h-11 rounded-xl border-slate-200 bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="w-full rounded-2xl bg-emerald-600 py-3.5 font-heading text-[14px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            {mutation.isPending ? "Saving…" : "Save changes"}
          </button>
        </form>
      </div>
    </div>
  );
}