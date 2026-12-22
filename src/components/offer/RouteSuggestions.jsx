import { Clock, Route as RouteIcon } from "lucide-react";

/**
 * Shows 1–2 clickable OSRM route cards. Tapping a card calls onSelect with the
 * chosen route so the parent can fill the exact road distance and re-price.
 */
export default function RouteSuggestions({ routes, selected, onSelect, loading }) {
  if (loading) {
    return (
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">Suggested routes</p>
        <div className="h-16 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
        <div className="h-16 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
      </div>
    );
  }
  if (!routes || routes.length === 0) return null;
  return (
    <div className="space-y-2">
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">Suggested routes</p>
      {routes.map((r) => {
        const active = selected === r.index;
        return (
          <button
            key={r.index}
            type="button"
            onClick={() => onSelect(r)}
            className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-all ${
              active
                ? "border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600/20"
                : "border-slate-200 bg-white hover:bg-slate-50"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <RouteIcon className={`h-4 w-4 ${active ? "text-emerald-700" : "text-slate-400"}`} />
              <span>
                <span className="block text-[12.5px] font-semibold text-slate-800">
                  Route {r.index + 1}: {r.label}
                </span>
                <span className="flex items-center gap-1 text-[11px] text-slate-500">
                  <Clock className="h-3 w-3" />
                  {r.duration_min} min drive
                </span>
              </span>
            </span>
            <span className="font-heading text-[14px] font-semibold text-slate-900">{r.distance_km} km</span>
          </button>
        );
      })}
    </div>
  );
}