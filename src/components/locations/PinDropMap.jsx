import StreetTiles from "@/components/locations/StreetTiles";
import { useEffect, useState } from "react";
import { MapContainer, CircleMarker, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { places } from "@/lib/places";

function ClickHandler({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

// 1-tap "Pick Exact Spot on Map" pin-drop: tap the map to drop a pin, then
// reverse-geocode it to a short label and confirm. Used by LocationAutocomplete.
export default function PinDropMap({ initial, onConfirm, onClose }) {
  const [pos, setPos] = useState(initial || null);
  const [label, setLabel] = useState("");
  useEffect(() => {
    if (!pos) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const [item] = await places({point: pos, signal: controller.signal});
        if (!controller.signal.aborted && item) setLabel(item.label);
      } catch { /* Exact coordinates remain available offline. */ }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [pos]);

  const spot = pos && (label || `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}`);
  return (
    <Popup title="Pick the exact spot" onClose={onClose} bodyClass="flex flex-col"
      footer={<Button type="button" variant="brand" size="xl" className="w-full" disabled={!pos}
        onClick={() => onConfirm({ label: label || `${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`, lat: pos.lat, lng: pos.lng })}>Use this spot</Button>}>
      <div className="h-[46dvh] w-full overflow-hidden rounded-[14px] border border-rule md:h-[340px]">
        <MapContainer className="isolate" center={initial ? [initial.lat, initial.lng] : [22, 80]} zoom={initial ? 15 : 4} style={{ height: "100%", width: "100%" }}>
          <StreetTiles/>
          <ClickHandler onPick={l => {setLabel("");setPos(l)}} />
          {pos && <CircleMarker center={[pos.lat, pos.lng]} radius={11} pathOptions={{ color: "#00835e", fillColor: "#00835e", fillOpacity: 0.55 }} />}
        </MapContainer>
      </div>
      <p aria-live="polite" className={`mt-3 ${spot ? "font-bold" : "text-hint"}`}>{spot || "Zoom in and tap the map."}</p>
    </Popup>
  );
}
