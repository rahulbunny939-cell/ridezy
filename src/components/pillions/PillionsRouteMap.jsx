import StreetTiles from "@/components/locations/StreetTiles";
import { useEffect } from "react";
import { MapContainer, Polyline, CircleMarker, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Compact "pill" div-icon for the HOP-IN / HOP-OFF markers.
const pillIcon = (bg, text) =>
  L.divIcon({
    className: "ridezy-hop-pill",
    html: `<span style="display:inline-flex;align-items:center;justify-content:center;padding:2px 9px;border-radius:9999px;background:${bg};color:#fff;font-size:12px;font-weight:700;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.7)">${text}</span>`,
    iconSize: [72, 22],
    iconAnchor: [36, 11],
  });

function FitView({ geometry, pillion }) {
  const map = useMap();
  useEffect(() => {
    const pts = (geometry || []).map(([lng, lat]) => [lat, lng]);
    if (pillion) {
      if (pillion.pillion_start) pts.push([pillion.pillion_start.lat, pillion.pillion_start.lng]);
      if (pillion.pillion_end) pts.push([pillion.pillion_end.lat, pillion.pillion_end.lng]);
    }
    if (pts.length >= 2) map.fitBounds(pts, { padding: [30, 30] });
  }, [geometry, pillion]);
  return null;
}

function ZoomTo({ target }) {
  const map = useMap();
  useEffect(() => {
    if (target && typeof target.lat === "number") map.setView([target.lat, target.lng], 15, { animate: true });
  }, [target]);
  return null;
}

/**
 * Host route polyline + a selected pillion's HOP-IN / HOP-OFF snap points with
 * dashed walking connectors. `geometry` is [[lng, lat], ...] from OSRM.
 */
export default function PillionsRouteMap({ geometry, pillion, zoomTarget, height = 260 }) {
  const toLatLng = (g) => (g || []).map(([lng, lat]) => [lat, lng]);
  return (
    <div className="overflow-hidden rounded-[14px] border border-rule" style={{ height }}>
      <MapContainer className="isolate" center={[17.385, 78.4867]} zoom={12} style={{ height: "100%", width: "100%" }} scrollWheelZoom={false}>
        <StreetTiles/>
        <Polyline positions={toLatLng(geometry)} pathOptions={{ color: "#00835e", weight: 5, opacity: 0.9 }} />
        {pillion?.hop_in && pillion?.pillion_start && (
          <Polyline
            positions={[[pillion.pillion_start.lat, pillion.pillion_start.lng], [pillion.hop_in.lat, pillion.hop_in.lng]]}
            pathOptions={{ color: "#0ea5e9", weight: 3, dashArray: "5 8", opacity: 0.9 }}
          />
        )}
        {pillion?.hop_off && pillion?.pillion_end && (
          <Polyline
            positions={[[pillion.hop_off.lat, pillion.hop_off.lng], [pillion.pillion_end.lat, pillion.pillion_end.lng]]}
            pathOptions={{ color: "#0ea5e9", weight: 3, dashArray: "5 8", opacity: 0.9 }}
          />
        )}
        {pillion?.pillion_start && (
          <CircleMarker center={[pillion.pillion_start.lat, pillion.pillion_start.lng]} radius={6} pathOptions={{ color: "#0ea5e9", fillColor: "#0ea5e9", fillOpacity: 0.9 }}>
            <Popup>They start here</Popup>
          </CircleMarker>
        )}
        {pillion?.pillion_end && (
          <CircleMarker center={[pillion.pillion_end.lat, pillion.pillion_end.lng]} radius={6} pathOptions={{ color: "#1e293b", fillColor: "#1e293b", fillOpacity: 0.9 }}>
            <Popup>They're going here</Popup>
          </CircleMarker>
        )}
        {pillion?.hop_in && (
          <Marker position={[pillion.hop_in.lat, pillion.hop_in.lng]} icon={pillIcon("#00835e", "Pickup")}>
            <Popup>Nearest point on your route</Popup>
          </Marker>
        )}
        {pillion?.hop_off && (
          <Marker position={[pillion.hop_off.lat, pillion.hop_off.lng]} icon={pillIcon("#1e293b", "Drop-off")}>
            <Popup>Nearest point to where they're going</Popup>
          </Marker>
        )}
        <FitView geometry={geometry} pillion={pillion} />
        <ZoomTo target={zoomTarget} />
      </MapContainer>
    </div>
  );
}