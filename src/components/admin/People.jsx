import { useEffect, useState } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BigInput, BigSelect, Field } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { usePhone } from "@/hooks/use-phone";
import { useAuth } from "@/lib/AuthContext";
import { getPerson, setRole } from "@/lib/admin-fns";
import { findPeople, setSuspended } from "@/lib/support-fns";
import { DayName, firstName, rides } from "@/lib/waiting-view";
import ListState from "./ListState";
import { Answers, Facts, Heading, Note, Row, Split, useStaffAction } from "./parts";
import SuspendForm from "./SuspendForm";

const ROLES = { user: ["User", "They lose access to this page."], verifier: ["Verifier", "They can check IDs."],
  moderator: ["Moderator", "They can check IDs and answer help messages."], admin: ["Admin", "They can do everything here, including changing roles."] };

function Person({ id }) {
  const load = useServerFn(getPerson), { user } = useAuth();
  const person = useQuery({ queryKey: ["admin", "person", id], queryFn: () => load({ data: { user_id: id } }) });
  const [pick, setPick] = useState("");
  const [sure, setSure] = useState(false);
  const p = person.data, who = p?.name ? firstName(p) : "them", role = pick || p?.role;
  const assign = useStaffAction(setRole, (v) => `${who === "them" ? "Their" : `${who}'s`} role is now ${v.role}.`, () => setPick(""));
  const restore = useStaffAction(setSuspended, () => `${who} can use Ridezy again.`);
  return <ListState query={person} items={p ? [p] : []} empty="This account is gone.">
    {p && <>
      <Heading title={p.name || "No name yet"} sub={p.email} />
      <Facts facts={[["Phone", p.phone ? { phone: p.phone } : "Not added"], ["Joined", DayName(p.joined)], ["Last seen", p.last_login_at ? DayName(p.last_login_at) : "Never logged in"],
        ["Rides", rides(p)], ["Missed pickups", String(p.missed)], p.left && ["Account", "Deactivated by them"], p.suspended_at && ["Suspended", `${DayName(p.suspended_at)}: ${p.suspended_reason}`]].filter(Boolean)} />
      {sure ? <SuspendForm person={{ ...p, name: p.name || "them" }} onBack={() => setSure(false)} onDone={() => setSure(false)} /> : <>
        {!p.suspended_at && (id === user?.id ? <Note>This is you. Another admin can change your role.</Note> : <Field label="Role">
          <BigSelect value={role} disabled={assign.isPending} onChange={(e) => setPick(e.target.value)}>{Object.entries(ROLES).map(([value, [text]]) => <option key={value} value={value}>{text}</option>)}</BigSelect>
        </Field>)}
        {pick && pick !== p.role && <>
          <Note>{ROLES[pick][1]}</Note>
          <Answers busy={assign.isPending} yes={[`Make ${ROLES[pick][0].toLowerCase()}`, () => assign.mutate({ user_id: id, role: pick })]} no={["Cancel", () => setPick("")]} />
        </>}
        {p.history.length > 0 && <>
          <h3 className="mt-6 font-bold">History</h3>
          <ul className="mt-2">{p.history.map((h, i) => <li key={i} className="flex justify-between gap-3.5 border-t border-rule py-2.5 text-[15px]">
            <span className="min-w-0 [overflow-wrap:anywhere]">{h.text}{h.detail && <span className="block text-hint">{h.detail}</span>}</span><span className="shrink-0 text-hint">{DayName(h.at)}</span></li>)}</ul>
        </>}
        {p.suspended_at ? <>
          <Note>Restoring lets {who} log in, book and offer rides. Cancelled trips don&apos;t come back.</Note>
          <Button type="button" variant="quiet" size="xl" className="mt-3 text-base" disabled={restore.isPending} onClick={() => restore.mutate({ user_id: id, reason: null })}>Restore {who}</Button>
        </> : p.role === "user" && !pick && <Button type="button" variant="quiet" size="xl" className="mt-5 text-base text-wrong" onClick={() => setSure(true)}>Suspend {who}</Button>}
      </>}
    </>}
  </ListState>;
}

// Everyone with an account, newest first.
export default function People({ here, active }) {
  const phone = usePhone(), find = useServerFn(findPeople);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState(null);
  const [sheet, setSheet] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setQuery(text.trim()), 300); return () => clearTimeout(timer); }, [text]);
  const people = useInfiniteQuery({ queryKey: ["admin", "people", query], queryFn: ({ pageParam }) => find({ data: { query, page: pageParam } }), initialPageParam: 0,
    getNextPageParam: (last, all) => (all.length * 30 < last.total ? all.length : undefined), placeholderData: keepPreviousData });
  // Someone who signs up between two pages would push a name onto both.
  const items = [...new Map((people.data?.pages ?? []).flatMap((p) => p.items).map((p) => [p.id, p])).values()], total = people.data?.pages[0]?.total ?? 0;
  const current = picked ?? items[0]?.id;

  const list = <>
    <div className="mb-3"><Field label="Find a person"><BigInput type="search" placeholder="Name, email or phone" value={text} maxLength={100} onChange={(e) => { setText(e.target.value); setPicked(null); }} /></Field></div>
    <ListState query={people} items={items} empty={query ? `No one matches “${query}”.` : "No one has signed up yet."}>
      {items.map((p) => <Row key={p.id} title={p.name || "No name yet"} line={p.suspended_at ? "Suspended" : p.email || p.phone} bad={!!p.suspended_at} side={p.role !== "user" && ROLES[p.role][0]}
        selected={!phone && p.id === current} onSelect={() => { setPicked(p.id); setSheet(true); }} />)}
      <p aria-live="polite" className="border-t border-rule pt-3.5 text-[15px] text-hint">{query ? `${total.toLocaleString("en-IN")} found` : `Newest first. ${active === 1 ? "1 person was" : `${(active ?? 0).toLocaleString("en-IN")} people were`} active this week.`}</p>
      {people.hasNextPage && <Button type="button" variant="quiet" size="xl" className="mt-3 w-full text-base" disabled={people.isFetching} onClick={() => people.fetchNextPage()}>{people.isFetchingNextPage ? "Loading…" : "Show more"}</Button>}
    </ListState>
  </>;
  return <Split label="People" list={list} title="Person" open={here && sheet} onOpenChange={setSheet}>{current && <Person key={current} id={current} />}</Split>;
}
