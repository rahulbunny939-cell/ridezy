import { useEffect, useState } from "react";
import { IdCard, IndianRupee, MessageSquare, TriangleAlert } from "lucide-react";
import { usePhone } from "@/hooks/use-phone";
import { jobView, waited } from "@/lib/waiting-view";
import { cn } from "@/lib/utils";
import JobPanel from "./JobPanel";
import ListState from "./ListState";
import { Row, Split } from "./parts";

const ICONS = { safety: TriangleAlert, missed: TriangleAlert, pay: IndianRupee, id: IdCard, help: MessageSquare };
const FILTERS = [["safety", "Safety", ["safety", "missed"]], ["pay", "Money", ["pay"]], ["id", "IDs", ["id"]], ["help", "Help", ["help"]]];
const TWO_DAYS = 2 * 86400000;
const keyOf = (job) => `${job.kind}-${job.id}`;

export default function Waiting({ query, here }) {
  const phone = usePhone();
  const [filter, setFilter] = useState("all");
  const [picked, setPicked] = useState(null);
  const [sheet, setSheet] = useState(false);
  const { items = [], counts = {} } = query.data ?? {};
  const mine = FILTERS.filter(([, , kinds]) => kinds.some((k) => k in counts)).map(([id, text, kinds]) => [id, text, kinds.reduce((sum, k) => sum + (counts[k] ?? 0), 0)]);
  const total = mine.reduce((sum, [, , n]) => sum + n, 0);
  const shown = items.filter((j) => filter === "all" || jobView(j).filter === filter);
  const job = shown.find((j) => keyOf(j) === picked) ?? shown[0], current = job && keyOf(job);
  // Stay on this one when something more urgent arrives above it.
  useEffect(() => { if (current) setPicked(current); }, [current]);

  const list = <>
    {mine.length > 1 && <div role="group" aria-label="Show" className="-mx-4 mb-3.5 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:gap-2 md:px-0">
      {[["all", "All", total], ...mine].map(([id, text, n]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
        className={cn("min-h-11 shrink-0 rounded-xl border px-2.5 text-[15px] font-bold md:px-3", filter === id ? "border-ink bg-ink text-paper" : "border-rule hover:border-edge")}>{text} {n}</button>)}
    </div>}
    <ListState query={query} items={shown} empty={total ? "Nothing is waiting here." : "All done. Nothing is waiting."}>
      {shown.map((j) => { const view = jobView(j); return <Row key={keyOf(j)} icon={ICONS[j.kind]} alarm={jobView(j).filter === "safety" || j.category === "safety"} title={view.title} line={view.line}
        side={waited(j.since)} bold={Date.now() - Date.parse(j.since) >= TWO_DAYS} selected={!phone && j === job} onSelect={() => { setPicked(keyOf(j)); setSheet(true); }} />; })}
      {filter === "all" && total > items.length && <p className="border-t border-rule pt-3.5 text-[15px] text-hint">Showing {items.length} of {total}. The rest appear as you handle these.</p>}
    </ListState>
  </>;
  return <Split label="Waiting" list={list} title={job ? jobView(job).heading : ""} open={here && sheet} onOpenChange={setSheet}>
    {job && <JobPanel key={current} job={job} onDone={() => setSheet(false)} />}
  </Split>;
}
