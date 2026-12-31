import { Minus, Plus } from "lucide-react";

export default function FuelPricing({ options, fare, distance, onChange }) {
  if (!fare) return <p className="of-hint">Choose a route to see the price per seat.</p>;
  const { amounts, suggested } = options;
  const { price_per_seat: amount, minimum_fare: min, maximum_fare: max } = fare;
  const recommended = suggested.price_per_seat;
  const index = amounts.indexOf(amount);
  const feedback = amount === recommended ? "Recommended" : amount === max ? "Maximum price"
    : amount < recommended ? "Below recommended" : "Above recommended";
  return <div className="mt-4 rounded-2xl border border-rule bg-paper p-4">
    <div className="of-rate justify-between">
      <button type="button" disabled={!index} aria-label="Lower seat price" onClick={() => onChange(amounts[index-1])}><Minus/></button>
      <strong className="text-leaf" aria-live="polite">&#8377;{amount}</strong>
      <button type="button" disabled={index === amounts.length-1} aria-label="Raise seat price" onClick={() => onChange(amounts[index+1])}><Plus/></button>
    </div>
    <div className="mt-2 text-center text-sm font-semibold">{feedback}</div>
    <input type="range" className="mt-2 h-10 w-full accent-emerald-700" aria-label="Full route price per seat"
      aria-valuetext={amount + " rupees per seat"} disabled={min === max} min={0} max={amounts.length-1}
      value={index} onChange={e => onChange(amounts[Number(e.target.value)])}/>
    <div className="flex justify-between text-sm text-hint"><span>Min &#8377;{min}</span><span>Max &#8377;{max}</span></div>
    <button type="button" className="my-1 min-h-11 w-full font-semibold text-leaf" disabled={amount === recommended}
      onClick={() => onChange(recommended)}>{amount === recommended ? "Recommended" : "Reset to recommended"} &middot; &#8377;{recommended}</button>
    <div className="flex justify-between border-t border-rule pt-3 font-semibold"><span>All seats filled</span><span>&#8377;{fare.ride_total}</span></div>
    <p className="of-hint">{distance} km &middot; About &#8377;{(amount / distance).toFixed(2)}/km per seat. Riders pay only for the section they ride. Walking is free.</p>
  </div>;
}
