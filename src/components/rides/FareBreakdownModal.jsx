import { useEffect, useState, lazy, Suspense } from "react";
import { BigInput, Choices, Field } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { useServerFn } from "@tanstack/react-start";
import { osrmRoutes, reverseGeocodeBatch } from "@/lib/server-fns";
import { shortLocation, pointToPolylineKm, cleanWaypointLabel, cityTokenOf } from "@/lib/format";
import LocationAutocomplete from "@/components/locations/LocationAutocomplete";

const RouteMapPreview = lazy(() => import("@/components/offer/RouteMapPreview"));

export default function FareBreakdownModal({ ride, onConfirm, onClose, requesting }) {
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
    <Popup title="Choose your pickup" note={`${shortLocation(ride.from_location)} to ${shortLocation(ride.to_location)}`} onClose={onClose}
      footer={<>
        <p className="flex items-baseline justify-between gap-3"><span className="text-hint">Pay the host directly</span><strong className="font-heading text-[26px] leading-none tracking-[-.045em]">₹{Number(ride.price_per_seat || 0)}</strong></p>
        <Button type="button" variant="brand" size="xl" className="mt-3 w-full" onClick={confirm} disabled={requesting || !pickup.trim()}>{requesting ? "Asking…" : "Ask for a seat"}</Button>
      </>}>
      {routes.length > 0 ? <Suspense fallback={<div className="h-44 rounded-[14px] bg-hover" />}>
        <RouteMapPreview routes={routes} selectedIndex={alt} onSelect={setAlt} height={176} chips={false} />
      </Suspense> : mapLoading && <div className="h-44 animate-pulse rounded-[14px] bg-hover" />}
      {routes.length > 1 && <Choices label="Road you prefer" value={alt} onChange={setAlt} options={routes.map((r, i) => [i, `${r.label || r.road || `Road ${i + 1}`}, ${r.duration_min} min`])} />}
      {pillsToShow.length > 0 && <Choices label="Areas on the way" value={activePill} onChange={(label) => selectPill(pillsToShow.find((p) => p.label === label))} options={pillsToShow.map((p) => [p.label, p.label])} />}
      <div className="mt-4">
        <label htmlFor="exact-pickup" className="mb-1.5 block text-[15px] font-bold">Exact pickup spot</label>
        <LocationAutocomplete id="exact-pickup" onPick={onExactPick} bias={bias} autoQuery={autoQuery} placeholder="Landmark, metro or bus stop"
          inputClassName="h-[58px] w-full rounded-[14px] border border-edge bg-paper pl-11 pr-10 text-lg font-medium text-ink" />
        <p aria-live="polite" className="mt-1.5 text-[15px] text-hint">
          {pickupCoords && onRoute ? <span className="font-bold text-jade">This is on the host&apos;s way.</span> : "Pickups are only along the host's route."}
        </p>
      </div>
      <Field label="Note about the road (optional)"><BigInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="Via NH 65, not the ring road" /></Field>
    </Popup>
  );
}
