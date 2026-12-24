import { useState } from "react";
import { Bike, Car, Filter, RotateCcw } from "lucide-react";
import TravelDatePicker from "./TravelDatePicker";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import LocationAutocomplete from "@/components/locations/LocationAutocomplete";

const VEHICLES = [
  { value: "All", icon: null },
  { value: "Car", icon: Car },
  { value: "Bike", icon: Bike },
];

export const EMPTY_FILTERS = { from: "", to: "", date: "", vehicle: "All", womenOnly: false };

// Optional search filters tucked inside a collapsible "Filters" pill so the
// Find a Ride feed stays clean; the pill shows the count of active filters.
export default function RideFilters({ filters, onChange }) {
  const [open, setOpen] = useState(true);
  const set = (patch) => onChange({ ...filters, ...patch });
  const activeCount =
    (filters.from ? 1 : 0) + (filters.to ? 1 : 0) + (filters.date ? 1 : 0) + (filters.womenOnly ? 1 : 0) + (filters.vehicle !== "All" ? 1 : 0);

  return (
    <div className="rounded-[24px] border border-slate-200/80 bg-white/85 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 md:px-5"
      >
        <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-slate-800">
          <Filter className="h-4 w-4 text-emerald-700" />
          Search & filters
          {activeCount > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-700 px-1.5 text-[10.5px] font-semibold text-white">
              {activeCount}
            </span>
          )}
        </span>
        <span className="text-[12px] font-medium text-slate-400">{open ? "Hide" : "Show"}</span>
      </button>
      {open && (
        <div className="border-t border-slate-100 p-4 md:p-5">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Starting location</Label>
              <LocationAutocomplete
                value={filters.from}
                onChange={(v) => set({ from: v, origin:undefined })}
                onPick={(item) => set({ from: item?.label || "", origin:item?{lat:item.lat,lng:item.lng}:undefined })}
                placeholder="Search metro, junction, area…"
                showGps
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Destination</Label>
              <LocationAutocomplete
                value={filters.to}
                onChange={(v) => set({ to: v, destination:undefined })}
                onPick={(item) => set({ to: item?.label || "", destination:item?{lat:item.lat,lng:item.lng}:undefined })}
                placeholder="Search metro, junction, area…"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Travel date</Label>
              <TravelDatePicker value={filters.date} onChange={date => set({ date })} clearable />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div className="flex items-center gap-1.5">
              {VEHICLES.map((v) => {
                const active = filters.vehicle === v.value;
                return (
                  <button
                    key={v.value}
                    type="button"
                    onClick={() => set({ vehicle: v.value })}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                      active ? "bg-emerald-700 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                    }`}
                  >
                    {v.icon && <v.icon className="h-3.5 w-3.5" strokeWidth={active ? 2.4 : 2} />}
                    {v.value}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-5">
              <label className="flex cursor-pointer items-center gap-2.5">
                <Switch
                  checked={filters.womenOnly}
                  onCheckedChange={(v) => set({ womenOnly: v })}
                  className="data-[state=checked]:bg-pink-500"
                />
                <span className="text-[12.5px] font-medium text-slate-600">Women-only rides</span>
              </label>
              <button
                type="button"
                onClick={() => onChange(EMPTY_FILTERS)}
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-400 transition-colors hover:text-slate-600"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
