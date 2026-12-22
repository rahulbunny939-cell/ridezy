import { Phone, MapPin, ShieldAlert, X } from "lucide-react";

export default function EmergencySosModal({ onClose, contactName, emergencyContact }) {
  const shareLocation = async () => {
    const text = `Ridezy SOS: I'm on a ride with ${contactName || "my Ridezy co-rider"}. Track me on Ridezy.`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {}
  };
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-emerald-600/70 px-4 py-6 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl ring-1 ring-rose-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-rose-600 text-white">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <p className="font-heading text-[16px] font-semibold text-rose-700">Emergency SOS</p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-slate-600">
          Stay calm. Use these quick actions during your ride. Your Ridezy trip details are shared with the emergency contact below.
        </p>
        <div className="mt-4 space-y-2.5">
          <a
            href="tel:112"
            className="flex items-center gap-3 rounded-2xl bg-rose-600 px-4 py-3 text-white transition-colors hover:bg-rose-700"
          >
            <Phone className="h-5 w-5" />
            <span className="text-[13px] font-semibold">Call 112 (Emergency)</span>
          </a>
          <a
            href="tel:100"
            className="flex items-center gap-3 rounded-2xl border border-rose-200 bg-white px-4 py-3 text-rose-700 transition-colors hover:bg-rose-50"
          >
            <Phone className="h-5 w-5" />
            <span className="text-[13px] font-semibold">Call 100 (Police)</span>
          </a>
          <button
            type="button"
            onClick={shareLocation}
            className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-700 transition-colors hover:bg-slate-50"
          >
            <MapPin className="h-5 w-5 text-emerald-700" />
            <span className="text-[13px] font-semibold">Share my live trip link</span>
          </button>
          {emergencyContact && (
            <a
              href={`tel:${emergencyContact}`}
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Phone className="h-5 w-5 text-emerald-700" />
              <span className="text-[13px] font-semibold">Call emergency contact ({emergencyContact})</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}