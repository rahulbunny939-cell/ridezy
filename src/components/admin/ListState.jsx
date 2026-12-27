import { Button } from "@/components/ui/button";

// What a staff list shows before its rows: loading, failed to load, or nothing there.
export default function ListState({ query, items, empty, children }) {
  if (query.isLoading) return <div role="status" aria-label="Loading">{[0, 1, 2].map((i) => <div key={i} className="mb-2 h-[72px] animate-pulse rounded-[18px] bg-hover" />)}</div>;
  if (query.isError && !query.data) return (
    <div role="alert" className="border-t border-rule py-6">
      <p className="mb-4 text-[17px]">This didn&apos;t load.</p>
      <Button type="button" variant="brand" size="xl" className="w-full max-w-[300px]" disabled={query.isFetching} onClick={() => query.refetch()}>{query.isFetching ? "Loading…" : "Try again"}</Button>
    </div>
  );
  return <>
    {query.isError && <p role="alert" className="mb-3 text-[15px] font-bold text-wrong">Couldn&apos;t refresh. This may be out of date.</p>}
    {items.length ? children : <p className="border-t border-rule py-8 text-[17px]">{empty}</p>}
  </>;
}
