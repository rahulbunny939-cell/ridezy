import { forwardRef } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const FIELD = "h-[58px] w-full rounded-[14px] border border-edge bg-paper px-[18px] text-lg font-medium text-ink disabled:opacity-60";

// The tall text field for pages with one main question.
export const BigInput = forwardRef(({ className, ...props }, ref) => (
  <input ref={ref} {...props} className={cn(FIELD, className)} />
));
BigInput.displayName = "BigInput";

export const BigSelect = ({ className, ...props }) => (
  <span className="relative block">
    <select {...props} className={cn(FIELD, "appearance-none pr-12", className)} />
    <ChevronDown size={20} aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2" />
  </span>
);

export const TextBox = ({ className, ...props }) => (
  <textarea rows={3} {...props} className={cn(FIELD, "block h-auto resize-none py-3.5", className)} />
);

// Pick one from a short list. options: [[value, text], ...]
export const Choices = ({ label, options, value, onChange }) => (
  <fieldset className="mt-5">
    <legend className="mb-1.5 text-[15px] font-bold">{label}</legend>
    <div className="flex flex-wrap gap-2">
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className={cn("min-h-11 rounded-[13px] border px-4 text-left text-[15px] font-bold", value === id ? "border-ink bg-ink text-paper" : "border-rule bg-paper hover:bg-hover")}>{text}</button>
      ))}
    </div>
  </fieldset>
);

// A field with its name above and an optional explanation below.
export function Field({ label, hint, children }) {
  return (
    <label className="mt-4 block text-[15px] font-bold text-ink">
      <span className="mb-1.5 block">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block font-medium text-hint">{hint}</span>}
    </label>
  );
}
