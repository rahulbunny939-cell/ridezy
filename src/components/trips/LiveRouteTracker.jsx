import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ExternalLink, Lock, MapPin, MapPinned, Navigation } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { startHeading, stopHeading, updateHostLive, getHostLive } from "@/lib/server-fns";

// Leaflet is heavy — load the map view only when the drawer opens.
const RouteMapView = lazy(() => import("@/components/trips/RouteMapView"));

const GPS_DENIED_MSG = "Please open https://ridezy.live in Chrome and allow Location permission.";

const relTime = (ts) => {
  if (!ts) return "";
  const mins = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 60000));
  if (mins < 1) return "Last updated just now";
  if (mins === 1) return "Last updated 1 min ago";
  return `Last updated ${mins} mins ago`;
};

/**
 * Host: a "Start Heading to Pickup" toggle that turns on navigator.geolocation
 * watchPosition, shares the live position with the pillion (throttled), and
 * notifies them by bell + email.
 * Pillion: a "View Route Map" drawer that polls the host's shared live position.
 * Both render a lazy Leaflet route map with See Pickup / See Drop / Google Maps.
 */
export default function LiveRouteTracker({ role, booking, coords, pickupLabel, dropLabel }) {
  const isHost = role === "host";
  const [open, setOpen] = useState(false);
  const [heading, setHeading] = useState(Boolean(booking?.heading));
  const [hostLive, setHostLive] = useState(null);
  const [lastUpd, setLastUpd] = useState(null);
  const [focus, setFocus] = useState(null);
  const watchId = useRef(null);
  const lastSent = useRef(0);
  const pollRef = useRef(null);

  const startHeadingFn = useServerFn(startHeading);
  const stopHeadingFn = useServerFn(stopHeading);
  const updateLiveFn = useServerFn(updateHostLive);
  const getLiveFn = useServerFn(getHostLive);

  const startWatch = () => {
    if (!navigator.geolocation) {
      toast.error("Live location isn't available on this device.");
      return;
    }
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setHostLive({ lat, lng });
        setLastUpd(Date.now());
        const now = Date.now();
        if (now - lastSent.current > 8000) {
          lastSent.current = now;
          updateLiveFn({ data: { booking_id: booking.id, lat, lng } }).catch(() => {});
        }
      },
      () => toast.error(GPS_DENIED_MSG),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );
  };

  const stopWatch = () => {
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
  };

  const toggleHeading = async () => {
    if (!isHost) return;
    if (!heading) {
      try {
        await startHeadingFn({ data: { booking_id: booking.id } });
        setHeading(true);
        startWatch();
        toast.success("Pillion notified — heading to pickup. Live location sharing on.");
      } catch {
        toast.error("Couldn't start live sharing.");
      }
    } else {
      try {
        await stopHeadingFn({ data: { booking_id: booking.id } });
      } catch {}
      setHeading(false);
      setHostLive(null);
      setLastUpd(null);
      stopWatch();
      toast.success("Live location sharing turned off.");
    }
  };

  // Pillion: poll the host's shared live position continuously while the card
  // is mounted (not only when the drawer is open) so the live status is
  // visible on the card itself during the trip.
  useEffect(() => {
    if (isHost) return;
    let alive = true;
    const pull = async () => {
      try {
        const r = await getLiveFn({ data: { booking_id: booking.id } });
        if (!alive) return;
        if (r?.heading && typeof r.host_live_lat === "number") {
          setHostLive({ lat: r.host_live_lat, lng: r.host_live_lng });
          setLastUpd(r.host_live_at ? new Date(r.host_live_at).getTime() : Date.now());
        } else {
          setHostLive(null);
          setLastUpd(null);
        }
      } catch {}
    };
    pull();
    pollRef.current = setInterval(pull, 10000);
    return () => {
      alive = false;
      clearInterval(pollRef.current);
    };
  }, [isHost, booking.id]);

  // Stop the host's GPS watch when the card unmounts.
  useEffect(() => () => stopWatch(), []);

  const hasCoords = coords?.start && coords?.end && typeof coords.start.lat === "number" && typeof coords.end.lat === "number";
  const gmaps = hasCoords
    ? `https://www.google.com/maps/dir/?api=1&origin=${coords.start.lat},${coords.start.lng}&destination=${coords.end.lat},${coords.end.lng}`
    : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {isHost && (
          <button
            type="button"
            onClick={toggleHeading}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              heading ? "bg-rose-600 text-white hover:bg-rose-700" : "border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
            }`}
          >
            <Navigation className="h-3.5 w-3.5" />
            {heading ? "Stop Live Sharing" : "Start Heading to Pickup"}
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50"
        >
          <MapPinned className="h-3.5 w-3.5" />
          {hostLive ? "View Live Host Map" : "View Route Map"}
        </button>
        {!isHost && (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold ring-1 ${
              hostLive ? "bg-emerald-50 text-emerald-800 ring-emerald-100" : "bg-amber-50 text-amber-800 ring-amber-100"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${hostLive ? "animate-pulse bg-emerald-500" : "bg-amber-400"}`} />
            {hostLive
              ? `Host is live${lastUpd ? ` · ${relTime(lastUpd)}` : ""}`
              : "Host hasn't started live sharing"}
          </span>
        )}
        {heading && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-[10.5px] font-semibold text-rose-700 ring-1 ring-rose-100">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
            Live to pillion
            {lastUpd && <span className="ml-1 font-normal text-rose-500/80">· {relTime(lastUpd)}</span>}
          </span>
        )}
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="h-[82vh] gap-0 p-0 sm:max-w-xl">
          <SheetHeader className="border-b border-slate-100 px-5 py-4">
            <SheetTitle className="font-heading text-[15px] text-slate-900">
              {pickupLabel} → {dropLabel}
            </SheetTitle>
            {heading && lastUpd && (
              <p className="mt-1 text-[11px] text-slate-500">{relTime(lastUpd)}</p>
            )}
          </SheetHeader>
          {!isHost && (
            <div className={`flex items-center gap-2 border-b px-5 py-2.5 text-[11px] font-medium ${hostLive ? "border-emerald-100 bg-emerald-50/60 text-emerald-800" : "border-amber-100 bg-amber-50/70 text-amber-800"}`}>
              {hostLive ? (
                <>
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Host is sharing live location{lastUpd ? ` · ${relTime(lastUpd)}` : ""}
                </>
              ) : (
                <>
                  <Navigation className="h-3.5 w-3.5 shrink-0" />
                  Your host hasn't started live sharing yet. Ask them to tap "Start Heading to Pickup" to follow their live trip location.
                </>
              )}
            </div>
          )}
          <div className="h-[50vh] w-full">
            <Suspense
              fallback={<div className="grid h-full place-items-center text-[12px] text-slate-400">Loading map…</div>}
            >
              {hasCoords ? (
                <RouteMapView
                  start={{ ...coords.start, label: pickupLabel }}
                  end={{ ...coords.end, label: dropLabel }}
                  hostLive={hostLive}
                  focus={focus}
                />
              ) : (
                <div className="grid h-full place-items-center text-[12px] text-slate-400">
                  Route coordinates unavailable.
                </div>
              )}
            </Suspense>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-5 py-3">
            <button
              type="button"
              onClick={() => setFocus("pickup")}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-800"
            >
              <MapPin className="h-3.5 w-3.5" />
              See Pickup
            </button>
            <button
              type="button"
              onClick={() => setFocus("drop")}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <MapPin className="h-3.5 w-3.5" />
              See Drop
            </button>
            {gmaps && (
              <a
                href={gmaps}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Track Live in Google Maps
              </a>
            )}
          </div>
          <div className="flex items-start gap-2 border-t border-slate-100 px-5 py-3 text-[10.5px] leading-relaxed text-slate-500">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <p>
              Live location is shared only with your confirmed co-rider for this trip. Tip: keep your phone
              screen on while sharing — some phones pause background GPS when the screen locks. Official site:
              https://ridezy.live · support@ridezy.live.
            </p>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}