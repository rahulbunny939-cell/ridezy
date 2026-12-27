import { ChevronRight } from "lucide-react";

export const NEED = "rounded-lg bg-sun px-2.5 py-0.5 text-[15px] font-bold text-[#102e29]";

// One setting and what it's set to now.
export default function SettingRow({ title, value, need, selected, onSelect }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onSelect}
      className={`flex min-h-16 w-full items-center gap-3 border-2 border-transparent border-t-rule py-2 text-left hover:border-t-edge md:pl-[18px] md:pr-3.5 ${selected ? "md:rounded-[18px] md:!border-leaf" : ""}`}>
      <strong className="shrink-0">{title}</strong>
      <span className="min-w-0 flex-1 truncate text-right text-hint">{need ? <span className={NEED}>{value}</span> : value}</span>
      <ChevronRight size={20} aria-hidden="true" className="shrink-0 text-hint" />
    </button>
  );
}
