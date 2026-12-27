import { useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import Manage from "@/components/admin/Manage";
import People from "@/components/admin/People";
import Waiting from "@/components/admin/Waiting";
import { Segments } from "@/components/ui/segments";
import { listWaiting, peopleCounts } from "@/lib/admin-fns";

// Verifiers check IDs. Moderators also answer help messages. Admins do everything.
export default function AdminPage({ role = "user" }) {
  const admin = role === "admin";
  const [view, setView] = useState("waiting");
  // This page stays mounted behind the others, so it only checks for new work while it's open.
  const here = useRouterState({ select: (s) => s.location.pathname.startsWith("/admin") });
  const loadWaiting = useServerFn(listWaiting), loadCounts = useServerFn(peopleCounts);
  const waiting = useQuery({ queryKey: ["admin", "waiting"], queryFn: () => loadWaiting({ data: {} }), enabled: here, refetchInterval: 60000 });
  const counts = useQuery({ queryKey: ["admin", "counts"], queryFn: () => loadCounts({ data: {} }), enabled: here && admin && view === "people" });
  const left = Object.values(waiting.data?.counts ?? {}).reduce((sum, n) => sum + n, 0);
  const title = view === "manage" ? "Manage" : view === "people" ? counts.data ? `${counts.data.total.toLocaleString("en-IN")} ${counts.data.total === 1 ? "person" : "people"}` : "People"
    : waiting.data ? left ? `${left.toLocaleString("en-IN")} waiting` : "All done" : "Waiting";
  return (
    <div className="text-base leading-normal text-ink [&_:focus-visible]:outline-sun">
      <div className="flex flex-wrap items-center justify-between gap-3.5">
        <h1 className="font-heading text-[27px] font-bold leading-tight tracking-[-.05em] md:text-4xl">{title}</h1>
        {admin && <Segments label="Show" value={view} onChange={setView} className="max-md:flex max-md:w-full" options={[["waiting", "Waiting"], ["people", "People"], ["manage", "Manage"]]} />}
      </div>
      {view === "waiting" && <Waiting query={waiting} here={here} />}
      {view === "people" && <People here={here} active={counts.data?.active} />}
      {view === "manage" && <Manage here={here} onPeople={() => setView("people")} />}
    </div>
  );
}
