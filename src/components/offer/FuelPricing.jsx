import { Minus, Plus } from "lucide-react";

const rupees = value => Number.isInteger(value) ? value : value.toFixed(2);

export default function FuelPricing({ limits, fare, rate, distance, onChange }) {
  return <>
    <div className="of-rate">
      <button type="button" disabled={rate <= limits.min} aria-label="Lower the rate" onClick={() => onChange(rate - limits.step)}><Minus size={22}/></button>
      <strong aria-live="polite">&#8377;{rupees(rate)}</strong>
      <button type="button" disabled={rate >= limits.max} aria-label="Raise the rate" onClick={() => onChange(rate + limits.step)}><Plus size={22}/></button>
      <span>Between &#8377;{rupees(limits.min)} and &#8377;{rupees(limits.max)}</span>
    </div>
    <p className="of-hint">{fare ? <>&#8377;{fare.price_per_seat} a seat for the full {distance} km. Anyone riding part of the way pays only for their part.</>
      : "Choose a route to see the price of a seat."}</p>
  </>;
}
