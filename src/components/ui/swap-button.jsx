import { ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function SwapButton({ className, children, ...props }) {
  return (
    <button type="button" aria-label="Swap start and destination" {...props}
      className={cn("grid h-11 w-11 place-items-center rounded-full border border-rule bg-paper hover:border-jade hover:text-jade", className)}>
      {children ?? <ArrowUpDown size={18} aria-hidden="true" />}
    </button>
  );
}
