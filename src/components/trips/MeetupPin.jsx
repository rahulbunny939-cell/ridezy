import { useState } from "react";
import { toast } from "sonner";
import { MapPin, Navigation } from "lucide-react";

export default function MeetupPin({ booking }) {
  const [pin, setPin] = useState(null);
  const [status, setStatus] = useState("");

  const capture = () => {
    if (!navigator.geolocation) {
      toast.error("Location isn't available on this device.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        toast.success("Your exact junction pin is ready to share.");
      },
      () => toast.error("Could not get your location. Allow location access."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const copyPin = () => {
    if (!pin) return;
    const url = `https://www.google.com/maps?q=${pin.lat},${pin.lng}`;
    const msg = `Meet me at ${booking.pickup_junction || booking.from_location} — ${url}`;
    navigator.clipboard?.writeText(msg).then(
      () => toast.success("Junction pin copied — paste it in the chat."),
      () => toast.error("Could not copy the pin."),
    );
  };

  return (
    <div className="space-y-2 rounded-2xl bg-emerald-50/50 p-3 ring-1 ring-emerald-100">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={capture}
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50"
        >
          <Navigation className="h-3.5 w-3.5" />
          Share Exact Junction Pin
        </button>
        {pin && (
          <button
            type="button"
            onClick={copyPin}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
          >
            <MapPin className="h-3.5 w-3.5" />
            Copy pin to share
          </button>
        )}
      </div>
      {pin && (
        <div className="flex flex-wrap gap-1.5">
          {["Reached Junction", "2 Mins Away", "At Metro Gate / Bus Stop"].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setStatus(s);
                toast.success(`Status sent: ${s}`);
              }}
              className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold ring-1 transition-colors ${
                status === s
                  ? "bg-emerald-600 text-white ring-emerald-600"
                  : "bg-white text-slate-600 ring-slate-200 hover:text-emerald-700"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}