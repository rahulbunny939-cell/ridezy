import { Bell, BellOff, Volume2, VolumeX } from "lucide-react";
import { useRideAlerts } from "@/lib/ride-alerts";

// Profile card: Enable Ride Alerts (OS permission) + Ridezy Signature Chime
// with Test Sound and Mute toggles.
export default function RideAlertsCard() {
  const a = useRideAlerts();
  return (
    <section className="mt-5 rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
      <h2 className="font-heading text-[15px] font-semibold text-slate-900">Ride Alerts & Signature Sound</h2>
      <p className="mt-1 text-[11.5px] text-slate-500">
        Get a Ridezy chime and a system notification for seat requests, ride confirmations, chat messages and matching route broadcasts.
      </p>

      <div className="mt-3 flex items-center justify-between rounded-2xl bg-slate-50/70 px-4 py-3 ring-1 ring-slate-100">
        <span className="flex items-center gap-2 text-[12.5px] font-semibold text-slate-700">
          {a.enabled ? <Bell className="h-4 w-4 text-emerald-600" /> : <BellOff className="h-4 w-4 text-slate-400" />} Enable Ride Alerts
        </span>
        <button
          type="button"
          onClick={a.toggleAlerts}
          disabled={a.busy}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold ring-1 transition-colors ${
            a.enabled ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
          }`}
        >
          {a.enabled ? "On" : a.busy ? "Enabling…" : "Enable"}
        </button>
      </div>
      {a.enabled && a.perm !== "granted" && (
        <p className="mt-2 text-[11px] text-amber-600">
          Notification permission is blocked — enable it in your browser site settings to receive system alerts.
        </p>
      )}

      <div className="mt-2 flex items-center justify-between rounded-2xl bg-slate-50/70 px-4 py-3 ring-1 ring-slate-100">
        <span className="flex items-center gap-2 text-[12.5px] font-semibold text-slate-700">
          {a.muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-emerald-600" />} Signature Chime
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={a.test}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200 transition-colors hover:bg-slate-50"
          >
            Test Sound
          </button>
          <button
            type="button"
            onClick={a.toggleMute}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold ring-1 transition-colors ${
              a.muted ? "bg-slate-100 text-slate-500 ring-slate-200" : "bg-emerald-50 text-emerald-700 ring-emerald-200"
            }`}
          >
            {a.muted ? "Unmute" : "Mute"}
          </button>
        </div>
      </div>
    </section>
  );
}