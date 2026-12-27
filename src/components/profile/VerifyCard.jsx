import { Check } from "lucide-react";
import { TripLine } from "@/components/trips/TripRow";
import { NEED } from "./SettingRow";

const STOPS = [["Phone", "30%"], ["Photo ID", "65%"], ["Licence", "calc(100% - 12px)"]];

// Verification as a route: three stops, with the car just before the next one.
export default function VerifyCard({ step, title, tag, need, selected, onSelect }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onSelect}
      className={`mb-3 block w-full rounded-[18px] border-2 border-rule px-3.5 py-4 text-left hover:border-edge md:px-[18px] md:py-5 ${selected ? "md:!border-leaf" : ""}`}>
      <span className="flex items-center justify-between gap-3">
        <strong className="font-heading text-xl leading-tight tracking-[-.035em]">{title}</strong>
        <span className={need ? NEED : "text-[15px] text-hint"}>{tag}</span>
      </span>
      <span aria-hidden="true" className="relative block">
        {step === 3 ? <span className="mb-1.5 mt-3.5 block h-7 pt-3"><i className="block border-t-[5px] border-leaf" /></span> : <TripLine at={[8, 47.5, 82][step]} />}
        {STOPS.map(([name, left], i) => (
          <span key={name} style={{ left }} className={`absolute top-[3px] grid h-[23px] w-[23px] -translate-x-1/2 place-items-center rounded-full border-4 ${i < step ? "border-leaf bg-leaf text-white" : i === step ? "border-sun bg-paper" : "border-edge bg-paper"}`}>
            {i < step && <Check size={14} strokeWidth={4} />}
          </span>
        ))}
      </span>
      <span className="relative block h-6 text-[15px] text-hint">
        {STOPS.map(([name, left], i) => (
          <span key={name} className={`absolute whitespace-nowrap ${i === 2 ? "right-0" : "-translate-x-1/2"}`} style={i === 2 ? undefined : { left }}>
            {name}{i < step && <span className="sr-only"> done</span>}
          </span>
        ))}
      </span>
    </button>
  );
}
