import { useState } from "react";
import TravelDatePicker from "./TravelDatePicker";
import TripFields from "@/components/locations/TripFields";
import { Button } from "@/components/ui/button";
import { Segments } from "@/components/ui/segments";
import { formatRideDate } from "@/lib/format";

export const EMPTY_FILTERS = { from: "", to: "", date: "", vehicle: "All", womenOnly: false };

export default function RideFilters({ tripType, onTripType, filters, onChange, editing, onEditing }) {
  const set = (patch) => onChange({ ...filters, ...patch });
  const ready = Boolean(filters.from && filters.to);
  // Once both places are set, phones show one small box so the rides start higher.
  const [touched, setTouched] = useState(!ready);
  const open = editing || touched || !ready;
  const place = (name) => name.split(",")[0];
  return (
    <section aria-label="Your trip" id="ride-search" className="scroll-mt-24">
      <Segments label="Trip type" value={tripType} onChange={onTripType} className="w-full md:w-auto"
        options={[["commute", "Daily commute"], ["intercity", "Intercity"]]} />
      {!open && <button type="button" onClick={() => onEditing(true)}
        className="mt-3 flex min-h-[76px] w-full items-center gap-3.5 rounded-[18px] border border-rule bg-paper px-4 py-2.5 text-left md:hidden">
        <svg viewBox="0 0 16 48" width="16" height="48" aria-hidden="true" className="shrink-0">
          <path d="M8 16V30" className="stroke-leaf" strokeWidth="3.5" strokeDasharray="0.1 6.5" strokeLinecap="round" />
          <circle cx="8" cy="7" r="5" className="fill-paper stroke-leaf" strokeWidth="4" /><circle cx="8" cy="40" r="7" className="fill-leaf" />
        </svg>
        <span className="min-w-0 flex-1 font-bold leading-relaxed">
          <span className="block truncate">{place(filters.from)}</span><span className="block truncate">{place(filters.to)}</span>
        </span>
        <span className="shrink-0 text-right text-[15px] text-hint">{filters.date ? formatRideDate(filters.date) : "Any date"}<strong className="block text-jade">Edit</strong></span>
      </button>}
      <TripFields row className={`mt-3.5 ${open ? "" : "max-md:hidden"}`}
        from={{ id: "ride-from", value: filters.from, placeholder: "Pickup location",
          onChange: (v) => { setTouched(true); set({ from: v, origin: undefined }); },
          onPick: (p) => set({ from: p?.label || "", origin: p ? { lat: p.lat, lng: p.lng } : undefined }) }}
        to={{ value: filters.to, placeholder: "Where to?",
          onChange: (v) => { setTouched(true); set({ to: v, destination: undefined }); },
          onPick: (p) => set({ to: p?.label || "", destination: p ? { lat: p.lat, lng: p.lng } : undefined }) }}
        onSwap={() => set({ from: filters.to, to: filters.from, origin: filters.destination, destination: filters.origin })}>
        <TravelDatePicker landing clearable value={filters.date} onChange={(date) => set({ date })} className="px-5 py-3 !text-[17px]" />
      </TripFields>
      {open && ready && <Button type="button" variant="brand" size="xl" className="mt-3 w-full md:hidden" onClick={() => { setTouched(false); onEditing(false); }}>Show rides</Button>}
      {tripType === "commute" && (filters.from || filters.to) && !(filters.origin && filters.destination) &&
        <p className="mt-3 text-[15px] text-hint">Pick both places from the list or map to see rides within an 800&nbsp;m walk.</p>}
    </section>
  );
}
