import StreetTiles from "@/components/locations/StreetTiles";
import { useEffect, useState } from "react";
import { MapContainer, CircleMarker, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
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

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-emerald-600/60 p-3" onClick={onClose}>
      <div className="w-full max-w-md rounded-3xl bg-white p-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-1 pb-2">
          <p className="font-heading text-[14px] font-semibold text-slate-900">Pick exact spot on map</p>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            ✕
          </button>
        </div>
        <div className="h-64 w-full overflow-hidden rounded-2xl">
          <MapContainer className="isolate" center={initial ? [initial.lat, initial.lng] : [22, 80]} zoom={initial ? 15 : 4} style={{ height: "100%", width: "100%" }}>
            <StreetTiles/>
            <ClickHandler onPick={l => {setLabel("");setPos(l)}} />
            {pos && <CircleMarker
              center={[pos.lat, pos.lng]}
              radius={11}
              pathOptions={{ color: "#0f766e", fillColor: "#0f766e", fillOpacity: 0.55 }}
            />}
          </MapContainer>
        </div>
        <p className="mt-2 px-1 text-[12px] text-slate-600">{label || (pos ? pos.lat.toFixed(5) + ", " + pos.lng.toFixed(5) : "Zoom in and tap the map to drop a pin.")}</p>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-slate-200 py-2 text-[12.5px] font-semibold text-slate-600"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!pos}
            onClick={() =>
              onConfirm({ label: label || `${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`, lat: pos.lat, lng: pos.lng })
            }
            className="flex-1 rounded-full bg-emerald-700 disabled:opacity-50 py-2 text-[12.5px] font-semibold text-white"
          >
            Confirm spot
          </button>
        </div>
      </div>
    </div>
  );
}