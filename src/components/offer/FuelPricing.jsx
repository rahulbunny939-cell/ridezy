import { Minus, Plus } from "lucide-react";

export default function FuelPricing({ limits, fare, rate, distance, seats, onChange }) {
  if (!fare) return <p className="text-sm text-slate-500">Select a route to see the fare.</p>;
  return (
    <div className="space-y-3">
      <label htmlFor="seat-rate" className="block text-xs font-medium uppercase tracking-wide text-slate-500">
        Rate per passenger
      </label>
      <div className="flex items-center justify-between gap-3">
        <button type="button" className="rz-fare-adjust" disabled={rate <= limits.min}
          aria-label="Decrease rate" onClick={() => onChange(rate - limits.step)}><Minus size={20}/></button>
        <output htmlFor="seat-rate" className="font-heading text-3xl font-semibold tabular-nums">
          &#8377;{rate.toFixed(2)}<span className="text-base font-medium text-slate-500">/km</span>
        </output>
        <button type="button" className="rz-fare-adjust" disabled={rate >= limits.max}
          aria-label="Increase rate" onClick={() => onChange(rate + limits.step)}><Plus size={20}/></button>
      </div>
      <div>
        <input id="seat-rate" type="range" min={limits.min} max={limits.max} step={limits.step} value={rate}
          className="block h-8 w-full cursor-pointer accent-emerald-700"
          onChange={event => onChange(Number(event.target.value))} />
        <div className="flex justify-between text-xs font-medium text-slate-500">
          <span>&#8377;{limits.min.toFixed(2)}/km</span><span>&#8377;{limits.max.toFixed(2)}/km</span>
        </div>
      </div>
      <div aria-live="polite" className="rz-fare-summary space-y-2 rounded-2xl p-4 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span>Full route per seat</span><strong className="text-xl">&#8377;{fare.price_per_seat}</strong>
        </div>
        <p>{distance} km &times; &#8377;{rate.toFixed(2)}/km</p>
        <div className="rz-breakdown flex justify-between gap-2 border-t pt-2">
          <span>{seats} {seats === 1 ? "seat" : "seats"} if full</span><strong>&#8377;{fare.ride_total}</strong>
        </div>
      </div>
      <p className="text-xs text-slate-500">Passengers travelling part of the route pay only for their section.</p>
    </div>
  );
}
