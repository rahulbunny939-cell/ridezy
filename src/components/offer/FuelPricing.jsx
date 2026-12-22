import { Fuel, Zap } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";

// Competitive non-commercial fuel-share pricing caps.
// Bike: default ₹4/km (min ₹3, max ₹5, min ₹20/ride).
// Car:  default ₹5/km (min ₹3.5, max ₹6.5, min ₹30/ride).
export const RATE = {
  Bike: { default: 4, min: 3, max: 5, minRide: 20, step: 0.5 },
  Car: { default: 5, min: 3.5, max: 6.5, minRide: 30, step: 0.5 },
};

export function computeFare(vehicleType, distanceKm, rate, peakBoost) {
  const dist = Number(distanceKm) || 0;
  const cfg = RATE[vehicleType] || RATE.Car;
  const r = Number(rate) || cfg.default;
  const base = Math.max(cfg.minRide, Math.round(dist * r));
  const total = base + (peakBoost ? 10 : 0);
  return { base, total };
}

/**
 * Min–Max rate stepper + Peak Traffic Fuel Boost toggle. The host adjusts the
 * per-km rate within legal caps; the seat fare re-computes live. Calls
 * `onChange({ rate, peak_boost })` whenever the selection changes.
 */
export default function FuelPricing({ vehicleType, distanceKm, rate, peakBoost, onChange }) {
  const cfg = RATE[vehicleType] || RATE.Car;
  const dist = Number(distanceKm) || 0;
  const { base, total } = computeFare(vehicleType, dist, rate, peakBoost);

  const clamp = (r) => Math.min(cfg.max, Math.max(cfg.min, Math.round(r * 2) / 2));
  const setRate = (r) => onChange?.({ rate: clamp(r), peak_boost: peakBoost });

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">Fuel share per seat</p>
          <p className="mt-0.5 text-[10.5px] text-slate-500">
            {vehicleType === "Bike" ? "Bike / scooter" : "Car (per seat)"} · ₹{cfg.min}–₹{cfg.max}/km · min ₹{cfg.minRide}/ride
          </p>
        </div>
        <div className="text-right">
          <p className="font-heading text-[20px] font-semibold leading-none text-slate-900">₹{total}</p>
          <p className="text-[10px] uppercase tracking-[0.1em] text-slate-400">{dist || 0} km</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <span className="text-[11px] font-medium text-slate-400">₹{cfg.min}/km</span>
        <input
          type="range"
          min={cfg.min}
          max={cfg.max}
          step={cfg.step}
          value={Number(rate) || cfg.default}
          onChange={(e) => setRate(parseFloat(e.target.value))}
          className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-slate-200 accent-emerald-700"
        />
        <span className="text-[11px] font-medium text-slate-400">₹{cfg.max}/km</span>
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Fuel className="h-4 w-4 text-emerald-700" />
          <span className="text-[12.5px] font-semibold text-slate-700">Rate ₹{Number(rate) || cfg.default}/km</span>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setRate((Number(rate) || cfg.default) - cfg.step)} className="grid h-7 w-7 place-items-center rounded-lg bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">−</button>
          <button type="button" onClick={() => setRate((Number(rate) || cfg.default) + cfg.step)} className="grid h-7 w-7 place-items-center rounded-lg bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">+</button>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-slate-100">
        <span className="text-[11.5px] text-slate-500">Base fare (min ₹{cfg.minRide})</span>
        <span className="font-heading text-[13px] font-semibold text-slate-800">₹{base}</span>
      </div>

      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-amber-50/70 px-3 py-2.5 ring-1 ring-amber-100">
        <span className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-amber-600" />
          <span>
            <span className="block text-[12.5px] font-semibold text-amber-900">Peak Traffic Fuel Boost (+₹10)</span>
            <span className="block text-[10.5px] text-amber-700/70">Optional surcharge for rush-hour commutes</span>
          </span>
        </span>
        <Checkbox
          checked={Boolean(peakBoost)}
          onCheckedChange={(v) => onChange?.({ rate: Number(rate) || cfg.default, peak_boost: Boolean(v) })}
          className="data-[state=checked]:border-amber-600 data-[state=checked]:bg-amber-600"
        />
      </label>
    </div>
  );
}