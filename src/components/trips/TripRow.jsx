import { Bike, Car } from "lucide-react";
import { shortLocation } from "@/lib/format";

// The route with the vehicle on it. at is how far along it is, 0 to 100.
export function TripLine({ at, bike }) {
  const Icon = bike ? Bike : Car;
  const x = `${Math.min(94, Math.max(6, at))}%`;
  return (
    <span aria-hidden="true" className="relative mb-1.5 mt-3.5 block h-7">
      <i className="absolute inset-x-0 top-3 border-t-[5px] border-dotted border-edge" style={{ left: `calc(${x} + 19px)` }} />
      <b className="absolute left-0 top-3 border-t-[5px] border-leaf" style={{ width: `calc(${x} - 19px)` }} />
      <span className="absolute top-0 grid h-7 w-[38px] -translate-x-1/2 place-items-center text-jade" style={{ left: x }}><Icon size={24} /></span>
    </span>
  );
}

export default function TripRow({ day, time, price, from, to, name, status, need, pos, bike, selected, onSelect }) {
  return <>
    {day && <h2 className="pb-2.5 pt-6 text-base font-bold first:pt-0 md:px-[18px]">{day}</h2>}
    <button type="button" aria-pressed={selected} onClick={onSelect}
      className={`-mx-3.5 block w-[calc(100%+28px)] border-2 border-transparent border-t-rule px-3.5 py-[18px] text-left text-[15px] hover:border-t-edge md:mx-0 md:w-full md:px-[18px] ${selected ? "md:rounded-[18px] md:!border-leaf" : ""}`}>
      <span className="flex items-baseline justify-between gap-3 font-heading text-[23px] font-bold leading-tight tracking-[-.04em]">
        <span>{time}</span>{price != null && <span>₹{price}</span>}
      </span>
      <TripLine at={pos * 50} bike={bike} />
      <span className="flex justify-between gap-5 text-hint">
        <span className="min-w-0 truncate">{shortLocation(from).split(",")[0]}</span><span className="min-w-0 truncate text-right">{shortLocation(to).split(",")[0]}</span>
      </span>
      <span className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-hint">
        <strong className="text-base text-ink">{name}</strong>
        <span className={need ? "rounded-lg bg-sun px-2.5 py-0.5 font-bold text-[#102e29]" : ""}>{status}</span>
      </span>
    </button>
  </>;
}
