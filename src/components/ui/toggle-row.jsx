import { cn } from "@/lib/utils";

// A full-width on/off setting: title, short explanation and switch.
export function ToggleRow({ title, children, checked, onChange, className }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className={cn("flex w-full items-center justify-between gap-5 border-t border-rule py-4 text-left text-[15px] text-hint", className)}>
      <span><strong className="block text-base text-ink">{title}</strong>{children}</span>
      <i aria-hidden="true" className={cn("flex h-[30px] w-[52px] shrink-0 rounded-full p-[3px] transition-colors", checked ? "bg-leaf" : "bg-edge")}>
        <b className={cn("h-6 w-6 rounded-full bg-white shadow transition-transform", checked && "translate-x-[22px]")} />
      </i>
    </button>
  );
}
