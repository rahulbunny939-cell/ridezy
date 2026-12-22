import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Megaphone, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createPillionRequest, getPillionBroadcastStatus } from "@/lib/server-fns";

const URGENCY = [
  { value: "daily", label: "Daily office / college commute" },
  { value: "urgent", label: "Urgent / emergency travel" },
  { value: "missed", label: "Missed bus / metro" },
];
const NEEDS = [
  { value: "standard", label: "Standard seat only" },
  { value: "bag", label: "Carrying bag / laptop" },
  { value: "helmet", label: "Need spare helmet" },
];
const CAP = 2;

export default function PillionRequestModal({ prefill = {}, onClose }) {
  const qc = useQueryClient();
  const [pickup, setPickup] = useState(prefill.pickup_junction || "");
  const [time, setTime] = useState(prefill.departure_time || "");
  const [urgency, setUrgency] = useState("daily");
  const [needs, setNeeds] = useState("standard");
  const [preferred, setPreferred] = useState("");
  const getStatus = useServerFn(getPillionBroadcastStatus);
  const create = useServerFn(createPillionRequest);
  const { data: status } = useQuery({
    queryKey: ["pillion-broadcast-status"],
    queryFn: () => getStatus({ data: {} }),
  });
  const loaded = typeof status?.used === "number";
  const used = loaded ? status.used : 0;
  const capped = loaded && used >= CAP;
  const remaining = Math.max(0, CAP - used);

  const mutation = useMutation({
    mutationFn: (vars) => create({ data: vars }),
    onSuccess: (res) => {
      if (res.status === "limit") toast.error("You've reached the 2 broadcasts/day limit. Try again tomorrow.");
      else if (res.status === "created") {
        toast.success("Alert sent to nearby verified hosts on this route.");
        qc.invalidateQueries({ queryKey: ["pillion-broadcast-status"] });
        onClose();
      } else toast.error("Could not send the alert.");
    },
    onError: () => toast.error("Could not send the alert."),
  });
  const submit = (e) => {
    e.preventDefault();
    if (capped) {
      toast.error("You've used all 2 daily broadcasts. Try again tomorrow.");
      return;
    }
    if (!prefill.from_location || !prefill.to_location || !prefill.date) {
      toast.error("Route and date are required.");
      return;
    }
    if (!pickup.trim()) {
      toast.error("Add your pickup junction.");
      return;
    }
    mutation.mutate({
      from_location: prefill.from_location,
      to_location: prefill.to_location,
      date: prefill.date,
      departure_time: time,
      pickup_junction: pickup,
      urgency,
      co_rider_needs: needs,
      preferred_route: preferred,
    });
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-emerald-600/50 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
              <Megaphone className="h-5 w-5" />
            </span>
            <div>
              <h3 className="font-heading text-[16px] font-semibold text-slate-900">Alert nearby verified hosts</h3>
              <p className="text-[11.5px] text-slate-500">
                {prefill.from_location} → {prefill.to_location} · {prefill.date}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div
          className={`mt-4 rounded-2xl px-4 py-3 text-[11.5px] font-semibold leading-relaxed ring-1 ${
            capped ? "bg-rose-50 text-rose-700 ring-rose-100" : "bg-emerald-50/60 text-emerald-800 ring-emerald-100"
          }`}
        >
          {!loaded
            ? "Checking today's broadcast limit…"
            : capped
            ? "You've used all 2 daily broadcasts. Come back tomorrow."
            : `${used} of ${CAP} daily broadcasts used today · ${remaining} of ${CAP} remaining today`}
        </div>
        <form onSubmit={submit} className="mt-5 space-y-5">
          <div className="space-y-2">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
              1) Pickup junction & needed departure time
            </Label>
            <Input value={pickup} onChange={(e) => setPickup(e.target.value)} placeholder="e.g. Paradise Junction" className="h-11 rounded-xl border-slate-200 bg-white" />
            <Input value={time} onChange={(e) => setTime(e.target.value)} placeholder="Needed departure time e.g. 9:30 AM" className="h-11 rounded-xl border-slate-200 bg-white" />
          </div>
          <div className="space-y-2">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">2) Urgency / purpose</Label>
            <div className="grid gap-2">
              {URGENCY.map((u) => (
                <button
                  key={u.value}
                  type="button"
                  onClick={() => setUrgency(u.value)}
                  className={`rounded-2xl border px-4 py-3 text-left text-[12.5px] font-semibold transition-all ${
                    urgency === u.value
                      ? "border-emerald-600 bg-emerald-50/70 text-emerald-800 ring-1 ring-emerald-600/20"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
              3) Co-rider needs & preferred road
            </Label>
            <div className="grid gap-2">
              {NEEDS.map((n) => (
                <button
                  key={n.value}
                  type="button"
                  onClick={() => setNeeds(n.value)}
                  className={`rounded-2xl border px-4 py-3 text-left text-[12.5px] font-semibold transition-all ${
                    needs === n.value
                      ? "border-emerald-600 bg-emerald-50/70 text-emerald-800 ring-1 ring-emerald-600/20"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                  }`}
                >
                  {n.label}
                </button>
              ))}
            </div>
            <Input value={preferred} onChange={(e) => setPreferred(e.target.value)} placeholder="Optional preferred route / landmark note" className="h-11 rounded-xl border-slate-200 bg-white" />
          </div>
          <p className="rounded-2xl bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-slate-500">
            Your alert is visible to verified hosts on this corridor. Limited to 2 broadcasts per day to prevent spam.
          </p>
          <button
            type="submit"
            disabled={mutation.isPending || capped || !loaded}
            className="w-full rounded-2xl bg-emerald-600 py-3.5 font-heading text-[14px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {capped ? "Daily limit reached" : mutation.isPending ? "Sending…" : "Send alert to nearby hosts"}
          </button>
        </form>
      </div>
    </div>
  );
}