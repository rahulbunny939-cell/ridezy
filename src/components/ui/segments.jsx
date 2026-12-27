import { cn } from "@/lib/utils";

// Pick one of a few choices. options: [[value, text, disabled?], ...]
export function Segments({ label, options, value, onChange, className }) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex gap-1 rounded-[15px] bg-hover p-1", className)}>
      {options.map(([id, text, disabled]) => (
        <button key={String(id)} type="button" aria-pressed={value === id} disabled={disabled} onClick={() => onChange(id)}
          className={cn("min-h-11 flex-1 whitespace-nowrap rounded-[11px] px-[18px] text-base font-bold max-md:px-3.5 disabled:cursor-not-allowed disabled:opacity-45", value === id && "bg-ink text-paper")}>
          {text}
        </button>
      ))}
    </div>
  );
}
