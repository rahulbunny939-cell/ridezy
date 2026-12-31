import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { setRates } from "@/lib/admin-fns";
import { pricingFields, ratesDiff, ratesProblem, withRates } from "@/lib/ride-pricing";
import { getRates } from "@/lib/server-fns";
import ListState from "./ListState";
import { Answers, Facts, Heading, Note, Quote, useStaffAction } from "./parts";

const COLUMNS = [["min", "Lowest"], ["initial", "Suggested"], ["max", "Highest"]];

function Form({ live, category }) {
  const KM = category === "Intercity" ? 268 : 18;
  const cache = useQueryClient();
  const [text, setText] = useState(() => Object.fromEntries(["Car", "Bike"].map((v) => [v, Object.fromEntries(COLUMNS.map(([k]) => [k, live[v][k].toFixed(2)]))])));
  const [sure, setSure] = useState(false);
  const save = useStaffAction(setRates, () => "Prices changed.", () => { setSure(false); return cache.invalidateQueries({ queryKey: ["rates"] }); });
  const typed = Object.fromEntries(["Car", "Bike"].map((v) => [v, Object.fromEntries(COLUMNS.map(([k]) => [k, text[v][k].trim() ? Number(text[v][k]) : NaN]))]));
  const problem = ratesProblem(typed,category), rates = withRates(typed,category), changes = problem ? [] : ratesDiff(live, rates);
  const seat = (v, k) => `₹${pricingFields(KM, rates[v][k], 1, v, rates).price_per_seat}`;
  if (sure) return <>
    <Heading title="Check the new prices" sub="For each km, for each seat" />
    <Facts facts={changes} />
    <Quote>New rides use these prices straight away. Rides and weekly commutes already listed or booked keep theirs. The home page and rules update too.</Quote>
    <Answers busy={save.isPending} yes={["Change prices", () => save.mutate({...typed,category})]} no={["Go back", () => setSure(false)]} />
  </>;
  return <>
    <Heading title="Prices" sub="For each km, for each seat" />
    <div className="mt-5 grid grid-cols-[42px_repeat(3,minmax(0,1fr))] items-center gap-2 md:grid-cols-[70px_repeat(3,minmax(0,1fr))] md:gap-3">
      <span />{COLUMNS.map(([k, name]) => <span key={k} className="text-[15px] font-bold">{name}</span>)}
      {["Car", "Bike"].map((v) => [<strong key={v}>{v}</strong>, ...COLUMNS.map(([k, name]) => (
        <span key={v + k} className="flex min-h-[54px] items-center gap-1 rounded-[13px] border border-edge bg-paper px-2.5 font-semibold focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-sun">₹
          <input inputMode="decimal" aria-label={`${v}, ${name.toLowerCase()}`} value={text[v][k]} onChange={(e) => setText({ ...text, [v]: { ...text[v], [k]: e.target.value } })} className="w-full min-w-0 bg-transparent py-3 text-lg font-semibold !outline-none" /></span>))])}
    </div>
    <p role={problem ? "alert" : undefined} className={`mt-3.5 text-[15px] ${problem ? "font-bold text-wrong" : "text-hint"}`}>{problem || "Set rates in steps of " + rates.Car.step*100 + " paise. Hosts choose a whole-rupee price per seat."}</p>
    {!problem && <Facts facts={["Car", "Bike"].map((v) => [`${KM} km by ${v.toLowerCase()}`, `${seat(v, "min")} to ${seat(v, "max")} a seat, suggested ${seat(v, "initial")}`])} />}
    <Note>Keep prices below what the trip costs to run, so it stays cost sharing.</Note>
    <Button type="button" variant="brand" size="xl" className="mt-5 w-full" disabled={!changes.length} onClick={() => setSure(true)}>Check changes</Button>
  </>;
}

export default function Prices() {
  const [category,setCategory] = useState("Metro");
  const load = useServerFn(getRates);
  // Always the saved prices, never the built-in ones: editing the wrong starting point would undo a change.
  const live = useQuery({ queryKey: ["rates"], queryFn: () => load(), staleTime: 60000 });
  return <ListState query={live} items={[1]}>{live.data && <>
    <select aria-label="Pricing category" className="mb-4 rounded-xl border bg-paper p-3" value={category} onChange={e=>setCategory(e.target.value)}>
      {Object.keys(live.data).map(name=><option key={name}>{name}</option>)}
    </select>
    <Form key={category+JSON.stringify(live.data)} live={live.data[category]} category={category} /></>}</ListState>;
}
