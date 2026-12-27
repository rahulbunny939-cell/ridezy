import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Megaphone } from "lucide-react";
import { listPillionRequests, acceptPillionRequest } from "@/lib/server-fns";
import { formatRideDate } from "@/lib/format";

const URGENCY_LABEL = { daily: "Daily commute", urgent: "Urgent / emergency", missed: "Missed bus / metro" };
const NEEDS_LABEL = { bag: "Carrying bag / laptop", helmet: "Need spare helmet", standard: "Standard seat" };

export default function PillionRequestsFeed() {
  const list = useServerFn(listPillionRequests);
  const accept = useServerFn(acceptPillionRequest);
  const queryClient = useQueryClient();
  const { data = [], isLoading } = useQuery({
    queryKey: ["pillion-requests"],
    queryFn: () => list({ data: {} }),
    staleTime: 60000,
  });
  const mutation = useMutation({
    mutationFn: (vars) => accept({ data: vars }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success("Ride created and pillion accepted! Opening My Trips…");
        queryClient.invalidateQueries({ queryKey: ["pillion-requests"] });
        queryClient.invalidateQueries({ queryKey: ["my-trips"] });
      } else if (res.reason === "city_limit") {
        toast.error("City Commute is limited to 65 km. Offer this route as Intercity.");
      } else if (res.reason === "no_route") {
        toast.error("Could not verify the commute distance. Try again.");
      } else if (res.reason === "no_vehicle") {
        toast.error("Offer your first ride to set vehicle details, then accept pillion requests.");
      } else if (res.reason === "closed") {
        toast.error("This pillion request was already taken.");
      } else toast.error("Could not accept this request.");
    },
    onError: () => toast.error("Could not accept this request."),
  });
  if (isLoading || !data.length) return null;
  return (
    <section className="rounded-[24px] border border-emerald-100 bg-white p-5">
      <div className="flex items-center gap-2">
        <Megaphone className="h-4 w-4 text-emerald-700" />
        <h3 className="font-heading text-[14px] font-semibold text-emerald-900">Pillions looking for rides on your route</h3>
      </div>
      <p className="mt-1 text-[11.5px] text-emerald-900/70">
        Accept in one click — we'll create a ride with your vehicle details and confirm the pillion.
      </p>
      <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        {data.map((r) => (
          <li key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="font-heading text-[13.5px] font-semibold text-slate-900">
              {r.from_location} → {r.to_location}
            </p>
            <p className="mt-1 text-[11.5px] text-slate-500">
              {formatRideDate(r.date)}
              {r.departure_time ? ` · ${r.departure_time}` : ""}
            </p>
            {r.pickup_junction && <p className="text-[11px] text-emerald-700">Pickup: {r.pickup_junction}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-slate-50 px-2.5 py-1 text-[10.5px] font-medium text-slate-600 ring-1 ring-slate-200/70">
                {URGENCY_LABEL[r.urgency]}
              </span>
              <span className="rounded-full bg-slate-50 px-2.5 py-1 text-[10.5px] font-medium text-slate-600 ring-1 ring-slate-200/70">
                {NEEDS_LABEL[r.co_rider_needs]}
              </span>
              {r.preferred_route && (
                <span className="rounded-full bg-slate-50 px-2.5 py-1 text-[10.5px] font-medium text-slate-600 ring-1 ring-slate-200/70">
                  {r.preferred_route}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => mutation.mutate({ request_id: r.id })}
              disabled={mutation.isPending}
              className="mt-3 w-full rounded-full bg-emerald-700 px-4 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
            >
              {mutation.isPending ? "Accepting…" : "Offer Ride & Accept Pillion"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}