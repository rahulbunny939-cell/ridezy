import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Car, ChevronRight, Footprints, Share2, Users } from "lucide-react";
import { listPillionsAlongRoute, acceptPillionRequest } from "@/lib/server-fns";
import PillionsRouteMap from "@/components/pillions/PillionsRouteMap";

const fmtKm = (km) => (km > 0 && km < 1 ? `${Math.round(km * 1000)} m` : `${km} km`);
const badgeClass = (pct) =>
  pct > 90 ? "bg-emerald-600 text-white" : pct > 80 ? "bg-lime-500 text-white" : "bg-slate-400 text-white";

function Timeline({ walkIn, shared, walkOut }) {
  const segs = [
    { v: Math.max(walkIn, 0.05), cls: "bg-sky-500" },
    { v: Math.max(shared, 0.1), cls: "bg-emerald-600" },
    { v: Math.max(walkOut, 0.05), cls: "bg-slate-400" },
  ];
  const total = segs.reduce((s, x) => s + x.v, 0);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3">
      <div className="flex items-center gap-1 text-[10.5px] font-semibold">
        <span className="flex items-center gap-1 text-sky-700"><Footprints className="h-3.5 w-3.5" /> {fmtKm(walkIn)}</span>
        <ChevronRight className="h-3 w-3 text-slate-300" />
        <span className="flex items-center gap-1 text-emerald-700"><Car className="h-3.5 w-3.5" /> {shared} km</span>
        <ChevronRight className="h-3 w-3 text-slate-300" />
        <span className="flex items-center gap-1 text-slate-600"><Footprints className="h-3.5 w-3.5" /> {fmtKm(walkOut)}</span>
      </div>
      <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-slate-100">
        {segs.map((s, i) => (
          <span key={i} className={s.cls} style={{ flex: s.v / total }} />
        ))}
      </div>
    </div>
  );
}

export default function PillionsAlongRouteFeed({ ride }) {
  const [selId, setSelId] = useState(null);
  const [zoom, setZoom] = useState(null);
  const queryClient = useQueryClient();
  const fetch = useServerFn(listPillionsAlongRoute);
  const { data, isLoading } = useQuery({
    queryKey: ["pillions-along", ride.id],
    queryFn: () => fetch({ data: { ride_id: ride.id } }),
  });
  const accept = useServerFn(acceptPillionRequest);
  const acceptMut = useMutation({
    mutationFn: (vars) => accept({ data: vars }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success("Ride offered to the pillion! They'll get your Start PIN.");
        queryClient.invalidateQueries({ queryKey: ["my-trips"] });
        queryClient.invalidateQueries({ queryKey: ["pillions-along", ride.id] });
      } else toast.error("Could not accept this request right now.");
    },
    onError: () => toast.error("Could not accept this request right now."),
  });

  const route = data?.route;
  const matches = data?.matches ?? [];
  const selected = selId ? matches.find((m) => m.request_id === selId) : matches[0];

  const share = async () => {
    const text = `Ridezy: I'm driving ${ride.from_location} → ${ride.to_location} on ${ride.date} at ${ride.departure_time}. Join me on Ridezy.`;
    try {
      if (navigator.share) await navigator.share({ title: "Ridezy route", text });
      else { await navigator.clipboard.writeText(text); toast.success("Route copied to share."); }
    } catch {}
  };

  if (isLoading) return <div className="h-44 animate-pulse rounded-2xl bg-slate-100" />;
  if (!route) return <p className="text-[12px] text-slate-400">No route data available.</p>;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-emerald-700 px-4 py-3 text-white">
        <p className="font-heading text-[13px] font-semibold">{ride.from_location} → {ride.to_location}</p>
        <p className="text-[11px] text-white/70">{ride.departure_time} · {ride.date} · {ride.vehicle_type} · ₹{route.price_per_seat} fuel share</p>
      </div>

      {matches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-5 py-8 text-center">
          <Users className="mx-auto h-7 w-7 text-slate-300" />
          <p className="mx-auto mt-2 max-w-sm text-[12.5px] leading-relaxed text-slate-500">
            No pillions along your route right now. New route broadcasts within 2.5 km of your line appear here automatically.
          </p>
          <button type="button" onClick={share} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800">
            <Share2 className="h-3.5 w-3.5" /> Share this route
          </button>
        </div>
      ) : (
        <>
          <PillionsRouteMap geometry={route.geometry} pillion={selected} zoomTarget={zoom} />

          {selected && (
            <>
              <div className="flex gap-2">
                <button type="button" onClick={() => setZoom(selected.hop_in)} className="flex-1 rounded-full border border-emerald-200 bg-emerald-50 py-1.5 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100">
                  See Pickup (HOP-IN)
                </button>
                <button type="button" onClick={() => setZoom(selected.hop_off)} className="flex-1 rounded-full border border-slate-200 bg-white py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50">
                  See Drop (HOP-OFF)
                </button>
              </div>
              <Timeline walkIn={selected.walk_in_km} shared={selected.shared_ride_km} walkOut={selected.walk_out_km} />
            </>
          )}

          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            {matches.length} pillion{matches.length === 1 ? "" : "s"} along your route
          </p>
          <ul className="space-y-2.5">
            {matches.map((m) => (
              <li key={m.request_id}>
                <button
                  type="button"
                  onClick={() => { setSelId(m.request_id); setZoom(null); }}
                  className={`w-full rounded-2xl border p-3 text-left transition-colors ${selected?.request_id === m.request_id ? "border-emerald-300 bg-emerald-50/50" : "border-slate-200 bg-white hover:bg-slate-50"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-slate-800">{m.user_name}</p>
                      <p className="truncate text-[11px] text-slate-500">{m.from_location} → {m.to_location} · {m.departure_time || "flexible"}</p>
                      <p className="truncate text-[11px] text-emerald-700">Pickup: {m.pickup_junction}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-bold ${badgeClass(m.match_pct)}`}>{m.match_pct}% match</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700"><Footprints className="h-3 w-3" />{fmtKm(m.walk_in_km)} walk</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">{m.shared_ride_km} km shared</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600"><Footprints className="h-3 w-3" />{fmtKm(m.walk_out_km)} walk</span>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); acceptMut.mutate({ request_id: m.request_id }); }}
                      disabled={acceptMut.isPending}
                      className="flex-1 rounded-full bg-emerald-700 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {acceptMut.isPending ? "Offering…" : `Offer Ride · ₹${m.fuel_share}`}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); share(); }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
                    >
                      <Share2 className="h-3.5 w-3.5" /> Share
                    </button>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}