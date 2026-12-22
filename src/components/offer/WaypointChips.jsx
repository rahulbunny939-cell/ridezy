import { useEffect, useRef, useState } from "react";
import { MapPin, Plus, Search, X } from "lucide-react";
import { geocode } from "@/lib/server-fns";
import { useServerFn } from "@tanstack/react-start";

/**
 * Multi-select chip dropdown for pickup areas, metro stations and junctions
 * along the host's chosen route. `options` are intermediate points sampled
 * from the OSRM geometry and reverse-geocoded by the parent. The host taps to
 * expose them as 1-tap pickup points; a search box adds extra stops via
 * Nominatim. Selected chips are stored as a comma-joined string for the ride.
 */
export default function WaypointChips({ options = [], selected = [], onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [extra, setExtra] = useState([]);
  const boxRef = useRef(null);
  const geocodeFn = useServerFn(geocode);
  const timer = useRef(null);

  useEffect(() => {
    const onClick = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const toggle = (label) => {
    const set = new Set(selected);
    if (set.has(label)) set.delete(label);
    else set.add(label);
    onChange(Array.from(set));
  };

  const runSearch = (term) => {
    setQuery(term);
    if (timer.current) clearTimeout(timer.current);
    if (term.trim().length < 3) return;
    timer.current = setTimeout(async () => {
      try {
        const res = await geocodeFn({ data: { q: term.trim() } });
        setExtra((res?.items ?? []).slice(0, 4));
      } catch {
        setExtra([]);
      }
    }, 300);
  };

  const allOptions = [...options, ...extra.filter((e) => !options.some((o) => o.label === e.label))];

  return (
    <div className="relative" ref={boxRef}>
      <div className="flex flex-wrap items-center gap-2">
        {selected.map((label) => (
          <span
            key={label}
            className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11.5px] font-semibold text-emerald-800 ring-1 ring-emerald-100"
          >
            {label}
            <button type="button" onClick={() => toggle(label)} className="text-emerald-500 hover:text-emerald-700">
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-3 py-1.5 text-[11.5px] font-semibold text-slate-600 transition-colors hover:border-emerald-300 hover:text-emerald-700"
        >
          <Plus className="h-3.5 w-3.5" />
          Add pickup point
        </button>
      </div>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={(e) => runSearch(e.target.value)}
              placeholder="Search a stop to add…"
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-[12.5px] placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-600/30"
            />
          </div>
          <div className="mt-2.5 max-h-56 space-y-1 overflow-y-auto">
            {allOptions.length === 0 && (
              <p className="px-2 py-3 text-[11.5px] text-slate-400">
                {options.length === 0 ? "Pick a suggested route first to load pickup points along the way." : "No matches."}
              </p>
            )}
            {allOptions.map((opt) => {
              const on = selected.includes(opt.label);
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => toggle(opt.label)}
                  className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                    on ? "bg-emerald-50/70" : "hover:bg-slate-50"
                  }`}
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] leading-relaxed text-slate-700">{opt.label}</span>
                    {opt.category && (
                      <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{opt.category}</span>
                    )}
                  </span>
                  <span
                    className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                      on ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300"
                    }`}
                  >
                    {on && <X className="h-3 w-3" />}
                  </span>
                </button>
              );
            })}
          </div>
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onChange([]);
                setOpen(false);
              }}
              className="mt-2 w-full rounded-xl py-1.5 text-[11px] font-semibold text-slate-400 hover:text-slate-600"
            >
              Clear all pickup points
            </button>
          )}
        </div>
      )}
    </div>
  );
}