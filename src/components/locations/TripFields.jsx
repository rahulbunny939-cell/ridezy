import LocationAutocomplete from "./LocationAutocomplete";
import { SwapButton } from "@/components/ui/swap-button";
import { cn } from "@/lib/utils";

// Styles the label, icon and input that LocationAutocomplete draws.
const FIELD = "[&_label]:flex [&_label]:cursor-text [&_label]:items-center [&_label]:gap-3.5 [&_label]:py-3 [&_label]:pl-5 [&_label]:pr-[70px] " +
  "[&_label>svg]:w-5 [&_label>svg]:shrink-0 [&_label>svg]:text-jade [&_label>span]:min-w-0 [&_label>span]:flex-1 [&_label>span]:text-sm [&_label>span]:font-bold " +
  "[&_input]:block [&_input]:w-full [&_input]:text-ellipsis [&_input]:border-0 [&_input]:bg-transparent [&_input]:py-0.5 [&_input]:text-lg [&_input]:font-medium [&_input]:text-ink [&_input]:!outline-none " +
  "[&_input::placeholder]:text-hint [&_label:focus-within>span]:text-jade";

// From, To and a swap button in one box. from and to take LocationAutocomplete's props, and a ref for scrolling to errors.
// row puts them side by side from tablet size up, with children (the date) as the last column.
export default function TripFields({ from, to, fromRef, toRef, onSwap, row, className, children }) {
  return (
    <div className={cn("relative grid items-center rounded-[18px] border border-rule bg-paper", FIELD,
      row && "md:grid-cols-[minmax(0,1fr)_44px_minmax(0,1fr)_210px] md:[&_label]:pr-4", className)}>
      <div ref={fromRef} className="min-w-0"><LocationAutocomplete landing="From" {...from} /></div>
      <SwapButton onClick={onSwap} className={cn("absolute right-3.5 top-[50px] z-10", row && "md:static")} />
      <div ref={toRef} className={cn("min-w-0 border-t border-rule", row && "md:border-0")}><LocationAutocomplete landing="To" {...to} /></div>
      {children && <div className={cn("border-t border-rule", row && "md:border-l md:border-t-0")}>{children}</div>}
    </div>
  );
}
