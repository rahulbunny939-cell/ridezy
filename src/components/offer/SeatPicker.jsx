import { Check, Plus } from "lucide-react";
import { ToggleRow } from "@/components/ui/toggle-row";

const TWO_ROWS = [["Front seat","front"],["Back seat, left","back a"],["Back seat, middle","back b"],["Back seat, right","back c"]];
const THREE_ROWS = [["Front seat","front"],["Middle row, left","mid a"],["Middle row, middle","mid b"],["Middle row, right","mid c"],
  ["Third row, left","third a"],["Third row, right","third c"]];

export const countSeats = ({ seats, third }) => seats.filter((on, i) => on && (third || i < 4)).length;

export default function SeatPicker({ value, onChange }) {
  const { seats, third } = value;
  const count = countSeats(value);
  function flipRow() {
    const next = { seats, third: !third };
    // Closing the third row must still leave one seat to offer.
    onChange(countSeats(next) ? next : { ...next, seats: [true, ...seats.slice(1)] });
  }
  return <>
    <div className="of-car" role="group" aria-label="Free seats">
      <svg viewBox="0 0 420 190" preserveAspectRatio="none" aria-hidden="true">
        <g className="of-wheel"><rect x="60" width="56" height="16" rx="6"/><rect x="300" width="56" height="16" rx="6"/><rect x="60" y="174" width="56" height="16" rx="6"/><rect x="300" y="174" width="56" height="16" rx="6"/></g>
        <path fill="#00835e" d="M36 7H348c46 0 70 34 70 88s-24 88-70 88H36C12 183 2 156 2 95S12 7 36 7Z"/>
        <path className="of-floor" d="M44 16H304c18 0 26 26 26 79s-8 79-26 79H44c-18 0-26-26-26-79s8-79 26-79Z"/>
        <path fill="#cfe5dd" d="M316 20c16 15 22 41 22 75s-6 60-22 75l20 4c18-18 25-44 25-79s-7-61-25-79Z"/>
      </svg>
      <span className="of-you">You</span>
      {(third ? THREE_ROWS : TWO_ROWS).map(([name, place], i) => <button key={name} type="button" className={place}
        aria-label={name} aria-pressed={seats[i]} disabled={seats[i] && count === 1}
        onClick={() => onChange({ third, seats: seats.map((on, j) => j === i ? !on : on) })}>
        {seats[i] ? <Check size={20} strokeWidth={3}/> : <Plus size={18} strokeWidth={3}/>}
      </button>)}
    </div>
    <div className="of-row3"><ToggleRow className="border-0 pb-0 pt-3.5" title="My car has a third row" checked={third} onChange={flipRow}/></div>
  </>;
}
