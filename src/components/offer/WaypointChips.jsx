import { Check, Plus } from "lucide-react";

export default function WaypointChips({ options, selected, onToggle, loading, hasRoute }) {
  if (!hasRoute) return <p className="text-sm text-slate-500">Choose a route to see stops.</p>;
  if (!options.length) return <p className="text-sm text-slate-500">No intermediate stops on this route.</p>;
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-500">Tap a numbered pin or a stop below. Choose only places where you can pull over safely and legally.</p>
      <div className="grid max-h-64 gap-2 overflow-y-auto overscroll-contain px-1 py-1 sm:grid-cols-2">
        {options.map(stop => {
          const active = selected.includes(stop.id);
          return <button key={stop.id} type="button" aria-pressed={active}
            onClick={() => onToggle(stop.id)}
            className={"flex min-w-0 items-center gap-3 rounded-xl border px-3 py-2 text-left " +
              (active ? "border-emerald-600 bg-[var(--wash)]" : "border-slate-200 bg-white")}>
            <span className={"grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold " +
              (active ? "bg-emerald-700 text-white" : "bg-[var(--wash)] text-emerald-700")}>{stop.id}</span>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-semibold">{stop.name || "Route stop " + stop.id}</span>
              <span className="block text-xs text-slate-500">{stop.distance} from start</span>
            </span>
            {active ? <Check size={18} className="text-emerald-700"/> : <Plus size={18} className="text-emerald-700"/>}
          </button>;
        })}
      </div>
      <p role="status" className="text-xs text-emerald-700">{selected.length} selected{loading && " / Looking up place names..."}</p>
    </div>
  );
}