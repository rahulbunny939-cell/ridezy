import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { listStaff } from "@/lib/admin-fns";
import ListState from "./ListState";
import { Answers, Heading, Note } from "./parts";
import SecondStep from "./SecondStep";

export default function Staff({ onPeople }) {
  const load = useServerFn(listStaff);
  const staff = useQuery({ queryKey: ["admin", "staff"], queryFn: () => load({ data: {} }) });
  const [setup, setSetup] = useState(false);
  const items = staff.data?.items ?? [], off = items.some((s) => s.me && !s.on);
  if (setup) return <><Heading title="Set up your second step" /><SecondStep onBack={() => setSetup(false)} onDone={() => setSetup(false)} /></>;
  return <>
    <Heading title="Staff" sub="Who has access, and how they log in" />
    <div className="mt-4"><ListState query={staff} items={items} empty="No staff yet.">
      <ul>{items.map((s) => <li key={s.id} className="flex items-center justify-between gap-3.5 border-t border-rule py-3">
        <span className="min-w-0 [overflow-wrap:anywhere]"><strong className="block">{s.name}{s.me && ", you"}</strong><span className="text-[15px] capitalize text-hint">{s.role}</span></span>
        <span className={`shrink-0 rounded-[9px] px-2.5 py-1 text-[15px] font-bold ${s.on ? "bg-hover" : "bg-sun text-[#102e29]"}`}>{s.on ? "Second step on" : "Not set up"}</span>
      </li>)}</ul>
      <Note>Staff can&apos;t see ID photos until they set up the second login step. To add someone, change their role in People.</Note>
      {off ? <Answers yes={["Set up mine", () => setSetup(true)]} no={["Open People", onPeople]} />
        : <Button type="button" variant="quiet" size="xl" className="mt-5 text-base" onClick={onPeople}>Open People</Button>}
    </ListState></div>
  </>;
}
