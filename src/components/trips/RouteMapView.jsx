import StreetTiles from "@/components/locations/StreetTiles";
import { useEffect } from "react";
import { MapContainer, CircleMarker, Polyline, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

function FlyController({ focus, start, end, hostLive }) {
  const map = useMap();
  useEffect(() => {
    if (focus === "pickup" && start) map.flyTo([start.lat, start.lng], 15, { duration: 0.6 });
    else if (focus === "drop" && end) map.flyTo([end.lat, end.lng], 15, { duration: 0.6 });
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (hostLive && typeof hostLive.lat === "number") map.flyTo([hostLive.lat, hostLive.lng], 15, { duration: 0.6 });
  }, [hostLive?.lat, hostLive?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/**
 * Leaflet + OpenStreetMap route view. Lazy-loaded only when the "View Route
 * Map" drawer opens, so the map library never weighs down the main bundle.
 * Shows the route line, pickup pin, drop pin and a live host marker.
 */
export default function RouteMapView({ start, end, hostLive, focus }) {
  const center = start && typeof start.lat === "number" ? [start.lat, start.lng] : [17.385, 78.4867];
  const points = [
    start && typeof start.lat === "number" ? [start.lat, start.lng] : null,
    end && typeof end.lat === "number" ? [end.lat, end.lng] : null,
  ].filter(Boolean);
  return (
    <MapContainer className="isolate" center={center} zoom={13} style={{ height: "100%", width: "100%" }} scrollWheelZoom>
      <StreetTiles/>
      {points.length > 1 && (
        <Polyline positions={points} pathOptions={{ color: "#0f766e", weight: 4, opacity: 0.85, dashArray: "2 8" }} />
      )}
      {start && typeof start.lat === "number" && (
        <CircleMarker center={[start.lat, start.lng]} radius={10} pathOptions={{ color: "#0f766e", fillColor: "#0f766e", fillOpacity: 0.95 }}>
          <Popup>Pickup: {start.label}</Popup>
        </CircleMarker>
      )}
      {end && typeof end.lat === "number" && (
        <CircleMarker center={[end.lat, end.lng]} radius={10} pathOptions={{ color: "#1e293b", fillColor: "#1e293b", fillOpacity: 0.95 }}>
          <Popup>Drop: {end.label}</Popup>
        </CircleMarker>
      )}
      {hostLive && typeof hostLive.lat === "number" && (
        <CircleMarker center={[hostLive.lat, hostLive.lng]} radius={9} pathOptions={{ color: "#dc2626", fillColor: "#dc2626", fillOpacity: 0.95 }}>
          <Popup>Host live location</Popup>
        </CircleMarker>
      )}
      <FlyController focus={focus} start={start} end={end} hostLive={hostLive} />
    </MapContainer>
  );
}