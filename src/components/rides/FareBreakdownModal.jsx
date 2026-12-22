import { useEffect, useState, lazy, Suspense } from "react";
import { Navigation, Route as RouteIcon, ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useServerFn } from "@tanstack/react-start";
import { osrmRoutes, reverseGeocodeBatch } from "@/lib/server-fns";
import { shortLocation, pointToPolylineKm, cleanWaypointLabel, cityTokenOf } from "@/lib/format";
import LocationAutocomplete from "@/components/locations/LocationAutocomplete";

const RouteMapPreview = lazy(() => import("@/components/offer/RouteMapPreview"));

export default function FareBreakdownModal({ ride, onConfirm, onClose, requesting }) {
  const fuel = Number(ride.price_per_seat || 0);
  const isBike = ride.vehicle_type === "Bike";
  const regularFee = isBike ? 5 : 10;
  const regularFeeNote = ride.trip_type === "intercity" ? "regular 10%" : `regular ₹${regularFee}`;
  const platformFee = 0;
  const total = fuel + platformFee;
  const fallbackLandmarks = String(ride.route_landmarks || "").split(",").map((s) => s.trim()).filter(Boolean);

  const [pickup, setPickup] = useState("");
  const [activePill, setActivePill] = useState("");
  const [pickupCoords, setPickupCoords] = useState(null);
  const [exact, setExact] = useState(null);
  const [bias, setBias] = useState(null);
  const [autoQuery, setAutoQuery] = useState("");
  const [note, setNote] = useState("");
  const [routes, setRoutes] = useState([]);
  const [alt, setAlt] = useState(0);
  const [pills, setPills] = useState([]);
  const [mapLoading, setMapLoading] = useState(false);

  const osrm = useServerFn(osrmRoutes);
  const reverseBatch = useServerFn(reverseGeocodeBatch);

  useEffect(() => {
    if (typeof ride.start_lat !== "number" || typeof ride.end_lat !== "number") return;
    let alive = true;
    setMapLoading(true);
    osrm({ data: { startLat: ride.start_lat, startLng: ride.start_lng, endLat: ride.end_lat, endLng: ride.end_lng } })
      .then((res) => { if (alive) { setRoutes(res?.routes ?? []); setAlt(0); setMapLoading(false); } })
      .catch(() => { if (alive) setMapLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ride.id]);

  // Derive deduplicated main route-area pills (with coordinates) from the
  // selected OSRM route, so a pill tap can both set the pickup and bias the
  // exact-location dropdown to landmarks near that area.
  useEffect(() => {
    const route = routes[alt];
    if (!route) { setPills([]); return; }
    let alive = true;
    const coords = route.geometry || [];
    if (coords.length < 4) { setPills([]); return; }
    const maxPts = 8;
    const step = Math.max(1, Math.floor(coords.length / (maxPts + 1)));
    const samples = [];
    for (let i = step; i < coords.length - 1 && samples.length < maxPts; i += step) {
      const [lng, lat] = coords[i];
      samples.push({ lat, lng });
    }
    reverseBatch({ data: { points: samples } })
      .then((res) => { if (alive) setPills(res?.items ?? []); })
      .catch(() => { if (alive) setPills([]); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes, alt]);

  // Strip Ward prefixes, drop generic / origin-destination city pills, dedupe
  // (case-insensitive) and cap at 8 clean corridor areas.
  const excludeCities = [cityTokenOf(ride.from_location), cityTokenOf(ride.to_location)].filter(Boolean);
  const rawPills = pills.length
    ? pills
    : fallbackLandmarks.map((l) => ({ label: l, lat: null, lng: null, category: "Area" }));
  const pillsToShow = (() => {
    const seen = new Set();
    const out = [];
    for (const p of rawPills) {
      const label = cleanWaypointLabel(p.label, { excludeCities });
      if (!label) continue;
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...p, label });
      if (out.length >= 8) break;
    }
    return out;
  })();

  const selectPill = (p) => {
    setActivePill(p.label);
    setPickup(p.label);
    const c = p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null;
    setPickupCoords(c);
    setExact(null);
    setBias(c);
    setAutoQuery(p.label);
  };

  const onExactPick = (item) => {
    if (!item) {
      setExact(null);
      if (activePill) {
        const ap = pillsToShow.find((x) => x.label === activePill);
        setPickup(activePill);
        setPickupCoords(ap && ap.lat != null ? { lat: ap.lat, lng: ap.lng } : null);
      } else {
        setPickup("");
        setPickupCoords(null);
      }
      return;
    }
    setExact(item);
    setPickup(item.label);
    setPickupCoords({ lat: item.lat, lng: item.lng });
  };

  const route = routes[alt];
  const onRoute = pickupCoords && route?.geometry?.length
    ? pointToPolylineKm(pickupCoords, route.geometry) <= 2.5
    : false;

  const confirm = () => {
    if (!pickup.trim()) return;
    const road = alt > 0 && routes[alt]?.road ? routes[alt].road : "";
    const prefers = [road, note.trim()].filter(Boolean).join("; ");
    onConfirm?.(prefers ? `${pickup.trim()} (prefers: ${prefers})` : pickup.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-emerald-600/60 px-4 py-6 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[10.5px] font-semibold text-amber-700 ring-1 ring-amber-100">
          <ShieldCheck className="h-3.5 w-3.5" /> On-Route Pickup Only
        </span>

        <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700">Fare breakdown</p>
        <h3 className="mt-1 font-heading text-lg font-semibold text-slate-900">
          {shortLocation(ride.from_location)} → {shortLocation(ride.to_location)}
        </h3>

        {routes.length > 0 && (
          <div className="mt-3">
            <Suspense fallback={<div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-slate-50" />}>
              <RouteMapPreview routes={routes} selectedIndex={alt} onSelect={setAlt} height={176} />
            </Suspense>
            <p className="mt-1.5 text-[10.5px] text-slate-400">Tap a grey alternate route to switch the preview. Share your preferred route below.</p>
          </div>
        )}
        {mapLoading && routes.length === 0 && (
          <div className="mt-3 h-44 animate-pulse rounded-2xl border border-slate-200 bg-slate-50" />
        )}

        <div className="mt-4 space-y-3 text-[13px]">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-slate-700">Driver fuel share</p>
              <p className="text-[10.5px] text-slate-400">Direct pickup-to-drop fare</p>
            </div>
            <p className="font-heading font-semibold text-slate-900">₹{fuel}</p>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-slate-700">Ridezy platform fee</p>
              <p className="text-[10.5px] text-emerald-600">Early Bird Free Launch · {regularFeeNote}</p>
            </div>
            <p className="font-heading font-semibold text-emerald-700">₹{platformFee}</p>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-3 font-heading text-[15px] font-semibold text-slate-900">
            <span>Total payable</span>
            <span>₹{total}</span>
          </div>
        </div>

        <div className="mt-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">Your pickup junction</p>
          {pillsToShow.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {pillsToShow.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => selectPill(p)}
                  className={`rounded-full px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
                    activePill === p.label ? "bg-emerald-700 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-[11px] text-slate-400">Loading pickup areas along the route…</p>
          )}

          <div className="mt-3">
            <LocationAutocomplete
              onPick={onExactPick}
              bias={bias}
              autoQuery={autoQuery}
              placeholder="Select or search exact pickup landmark / metro / stop"
              inputClassName="h-11 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-9 text-[13.5px] text-slate-800 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-600/30"
            />
            {pickupCoords && onRoute && (
              <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-100">
                <RouteIcon className="h-3 w-3" /> On Host’s Route
              </p>
            )}
          </div>
          <p className="mt-1.5 text-[10.5px] text-slate-400">Tap a main area to set your pickup, or search an exact landmark below it. Pickups happen only along the route — no off-route detours.</p>
        </div>

        <div className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">Preferred road / landmark (optional)</p>
          <div className="relative mt-2">
            <Navigation className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. via NH65, avoid ORR"
              className="h-11 rounded-xl border-slate-200 bg-white pl-9 text-[13px] placeholder:text-slate-400 focus-visible:ring-emerald-600/30"
            />
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-full border border-slate-200 bg-white py-2.5 text-[12.5px] font-semibold text-slate-600 transition-colors hover:bg-slate-50">
            Cancel
          </button>
          <button type="button" onClick={confirm} disabled={requesting || !pickup.trim()} className="flex-1 rounded-full bg-emerald-700 py-2.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60">
            {requesting ? "Requesting…" : "Confirm & Request"}
          </button>
        </div>
      </div>
    </div>
  );
}