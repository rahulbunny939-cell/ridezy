import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { formatRideDate, formatTime, shortLocation } from "@/lib/format";
import { shareText } from "@/lib/share";
import { listPillionsAlongRoute, acceptPillionRequest } from "@/lib/server-fns";
import PillionsRouteMap from "@/components/pillions/PillionsRouteMap";

const fmtKm = (km) => (km > 0 && km < 1 ? `${Math.round(km * 1000)} m` : `${km} km`);
export default function PillionsAlongRouteFeed({ ride, onClose }) {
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
        toast.success("Seat confirmed. They're in this trip now.");
        queryClient.invalidateQueries({ queryKey: ["my-trips"] });
        queryClient.invalidateQueries({ queryKey: ["pillions-along", ride.id] });
      } else toast.error("Could not take this rider. Try again.");
    },
    onError: () => toast.error("Could not take this rider. Try again."),
  });

  const route = data?.route;
  const matches = data?.matches ?? [];
  const selected = selId ? matches.find((m) => m.request_id === selId) : matches[0];

  const share = () => shareText(`I'm driving ${ride.from_location} to ${ride.to_location} on ${formatRideDate(ride.date)} at ${formatTime(ride.departure_time)}. Join me on Ridezy: ${window.location.origin}`, "Ride details copied.");

  return (
    <Popup title="Riders on this route" note={`${shortLocation(ride.from_location)} to ${shortLocation(ride.to_location)}, ${formatRideDate(ride.date)}`} onClose={onClose}>
      {isLoading ? <div role="status" aria-label="Looking for riders" className="h-44 animate-pulse rounded-[14px] bg-hover" />
        : !route ? <p className="text-hint">This route didn&apos;t load. Close this and try again.</p>
        : !matches.length ? <>
          <p className="text-hint">No one is asking for a ride near your route right now. New requests show up here.</p>
          <Button type="button" variant="brand" size="xl" className="mt-5 w-full" onClick={share}>Share your ride</Button>
        </> : <>
          <PillionsRouteMap geometry={route.geometry} pillion={selected} zoomTarget={zoom} height={220} />
          <ul className="mt-2">
            {matches.map((m) => {
              const on = selected?.request_id === m.request_id, first = m.user_name?.split(" ")[0] || "them";
              return <li key={m.request_id} className="border-b border-rule last:border-0">
                <button type="button" aria-pressed={on} className="block w-full py-3.5 text-left" onClick={() => { setSelId(m.request_id); setZoom(null); }}>
                  <span className="flex items-baseline justify-between gap-3"><strong className="text-lg leading-tight [overflow-wrap:anywhere]">{m.user_name}</strong><span className="shrink-0 font-bold text-jade">{m.match_pct}% match</span></span>
                  <span className="mt-1 block text-[15px] text-hint">{shortLocation(m.from_location)} to {shortLocation(m.to_location)}, {m.departure_time ? formatTime(m.departure_time) : "any time"}</span>
                </button>
                {on && <div className="pb-4">
                  <p className="text-[15px] text-hint">Pickup at {shortLocation(m.pickup_junction)}. Walks {fmtKm(m.walk_in_km)}, rides {fmtKm(m.shared_ride_km)} with you, then walks {fmtKm(m.walk_out_km)}.</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button type="button" variant="quiet" size="xl" className="min-h-12 px-2 text-base" onClick={() => setZoom({ ...m.hop_in })}>See pickup</Button>
                    <Button type="button" variant="quiet" size="xl" className="min-h-12 px-2 text-base" onClick={() => setZoom({ ...m.hop_off })}>See drop-off</Button>
                  </div>
                  <Button type="button" variant="brand" size="xl" className="mt-2 w-full" disabled={acceptMut.isPending} onClick={() => acceptMut.mutate({ request_id: m.request_id })}>{acceptMut.isPending ? "Saving…" : `Take ${first} for ₹${m.fuel_share}`}</Button>
                </div>}
              </li>;
            })}
          </ul>
        </>}
    </Popup>
  );
}
