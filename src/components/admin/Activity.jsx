import { useInfiniteQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { listActivity } from "@/lib/admin-fns";
import { dayTime } from "@/lib/waiting-view";
import ListState from "./ListState";
import { Heading } from "./parts";

export default function Activity() {
  const load = useServerFn(listActivity);
  const acts = useInfiniteQuery({ queryKey: ["admin", "activity"], queryFn: ({ pageParam }) => load({ data: { before: pageParam } }), initialPageParam: null, getNextPageParam: (last) => last.next ?? undefined });
  const items = acts.data?.pages.flatMap((p) => p.items) ?? [];
  return <>
    <Heading title="Activity" sub="What staff have done" />
    <div className="mt-4"><ListState query={acts} items={items} empty="Nothing yet. Decisions, downloads and changes show up here.">
      <ul>{items.map((a) => <li key={a.id} className="border-t border-rule py-3 [overflow-wrap:anywhere]">
        <strong className="block">{a.text}</strong>
        {a.detail && <span className="block text-[15px]">{a.detail}</span>}
        <span className="block text-[15px] text-hint">{a.by}, {dayTime(a.at)}</span>
      </li>)}</ul>
      {acts.hasNextPage && <Button type="button" variant="quiet" size="xl" className="mt-3 w-full text-base" disabled={acts.isFetching} onClick={() => acts.fetchNextPage()}>{acts.isFetchingNextPage ? "Loading…" : "Show more"}</Button>}
    </ListState></div>
  </>;
}
