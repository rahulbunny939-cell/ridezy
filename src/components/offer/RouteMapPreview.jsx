import StreetTiles from "@/components/locations/StreetTiles";
import { memo, useEffect } from "react";
import { MapContainer, Polyline, CircleMarker, Popup, Tooltip, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

// Recenter + fit the map to the selected route whenever it changes.
function FitController({ routes, selectedIndex }) {
  const map = useMap();
  useEffect(() => {
    const r = routes[selectedIndex] || routes[0];
    if (!r?.geometry?.length) return;
    const pts = r.geometry.map(([lng, lat]) => [lat, lng]);
    if (pts.length >= 2) map.fitBounds(pts, { padding: [28, 28] });
  }, [routes, selectedIndex]);
  return null;
}

/**
 * Interactive Leaflet route map. Draws up to 3 OSRM route polylines: the
 * selected route in bold teal, alternates in muted grey and clickable to switch.
 * Expects each route to carry `geometry` ([[lng, lat], ...]), `label`,
 * `distance_km`, `duration_min` and `road`.
 */
function RouteMapPreview({ routes = [], selectedIndex = 0, onSelect, stops = [], selectedStops = [], onToggleStop, height = 240, chips = true }) {
  if (!routes.length) return null;
  const sel = routes[selectedIndex] || routes[0];
  const toLatLng = (g) => (g || []).map(([lng, lat]) => [lat, lng]);
  const start = sel?.geometry?.[0];
  const end = sel?.geometry?.[sel.geometry.length - 1];
  return (
    <div className="relative isolate overflow-hidden rounded-2xl border border-slate-200" style={{ height }}>
      <MapContainer className="isolate" center={[17.385, 78.4867]} zoom={12} style={{ height: "100%", width: "100%" }} scrollWheelZoom={false}>
        <StreetTiles/>
        {routes.map((r, i) => (
          <Polyline
            key={i + (i === selectedIndex ? "-selected" : "")}
            positions={toLatLng(r.geometry)}
            eventHandlers={i !== selectedIndex && onSelect ? { click: () => onSelect(i) } : undefined}
            pathOptions={
              i === selectedIndex
                ? { color: "#00835e", weight: 6, opacity: 0.9 }
                : { color: "#94a3b8", weight: 3, opacity: 0.7, dashArray: "6 8" }
            }
          />
        ))}
        {stops.map(stop => {
          const active = selectedStops.includes(stop.id);
          return <CircleMarker key={stop.id} center={[stop.lat,stop.lng]} radius={12}
            eventHandlers={{ click: () => onToggleStop?.(stop.id) }}
            pathOptions={{color:"#007e59", weight:2, fillColor:active ? "#007e59" : "#fff", fillOpacity:1}}>
            <Tooltip permanent direction="center" className="rz-stop-number" opacity={1}>
              <span style={{color:active ? "#fff" : "#007e59"}}>{stop.id}</span>
            </Tooltip>
          </CircleMarker>;
        })}
        {start && (
          <CircleMarker center={[start[1], start[0]]} radius={8} pathOptions={{ color: "#00835e", fillColor: "#fff", fillOpacity: 0.95 }}>
            <Popup>Pickup</Popup>
          </CircleMarker>
        )}
        {end && (
          <CircleMarker center={[end[1], end[0]]} radius={8} pathOptions={{ color: "#00835e", fillColor: "#00835e", fillOpacity: 0.95 }}>
            <Popup>Drop</Popup>
          </CircleMarker>
        )}
        <FitController routes={routes} selectedIndex={selectedIndex} />
      </MapContainer>
      {chips && <div className="absolute bottom-6 left-2 right-2 flex max-h-20 flex-wrap items-center gap-1.5 overflow-y-auto p-1 pointer-events-none">
        {routes.map((r, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onSelect?.(i)}
            className={`pointer-events-auto rounded-full px-2.5 py-1 text-[10px] font-semibold ring-1 transition-colors ${
              i === selectedIndex
                ? "bg-emerald-700 text-white ring-emerald-700"
                : "bg-white/90 text-slate-600 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {r.label}{r.road ? ` · ${r.road}` : ""} · {r.distance_km} km · {r.duration_min} min
          </button>
        ))}
      </div>}
    </div>
  );
}

// Re-render only when the routes / selection / size actually change, so unrelated
// form state updates (vehicle type, trip type, peak boost…) never reconcile the
// mounted Leaflet map's DOM (which would throw a removeChild error).
export default memo(RouteMapPreview, (prev, next) =>
  prev.routes === next.routes &&
  prev.selectedIndex === next.selectedIndex &&
  prev.stops === next.stops && prev.selectedStops === next.selectedStops &&
  prev.height === next.height,
);