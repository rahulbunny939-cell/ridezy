import { ChevronDown } from "lucide-react";

const ITEM = "flex min-h-[46px] w-full items-center text-left font-medium hover:text-jade disabled:opacity-50";

// Folds the less-used actions away. actions: { text, onClick or href, danger, disabled }, and empty ones are skipped.
export function MoreActions({ actions }) {
  const shown = actions.filter(Boolean);
  if (!shown.length) return null;
  return (
    <details className="group mt-5 border-t border-rule">
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between font-bold [&::-webkit-details-marker]:hidden">
        More<ChevronDown size={20} aria-hidden="true" className="group-open:rotate-180" />
      </summary>
      {shown.map(({ text, href, danger, ...action }) => {
        const look = `${ITEM} ${danger ? "text-wrong hover:text-wrong" : ""}`;
        return href ? <a key={text} href={href} target="_blank" rel="noreferrer" className={look}>{text}</a>
          : <button key={text} type="button" {...action} className={look}>{text}</button>;
      })}
    </details>
  );
}
