import { Building2, MapPin } from "lucide-react";

const OPTIONS = [
  { value: "commute", label: "Office / City Commute", short: "Commute", icon: Building2 },
  { value: "intercity", label: "Intercity Travel", short: "Intercity", icon: MapPin },
];

export default function TripTypeToggle({ value, onChange, variant = "light", lockedIntercity = false }) {
  const dark = variant === "dark";
  return (
    <div
      className={`inline-flex w-full max-w-md rounded-full p-1 sm:w-auto ${
        dark ? "bg-white/10 ring-1 ring-white/15" : "bg-slate-100 ring-1 ring-slate-200/70"
      }`}
    >
      {OPTIONS.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            disabled={lockedIntercity && option.value !== "intercity"}
            onClick={() => { if (lockedIntercity && option.value !== "intercity") return; onChange(option.value); }}
          className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 py-2 text-[12.5px] font-medium transition-all duration-300 sm:px-4 disabled:cursor-not-allowed disabled:opacity-50 ${
              active
                ? dark
                  ? "bg-emerald-400 text-slate-900 shadow-[0_6px_18px_-8px_rgba(45,212,191,0.9)]"
                  : "bg-white text-slate-900 shadow-sm"
                : dark
                  ? "text-white/65 hover:text-white"
                  : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <option.icon className="h-4 w-4" strokeWidth={2} />
            <span className="hidden sm:inline">{option.label}</span>
            <span className="sm:hidden">{option.short}</span>
          </button>
        );
      })}
    </div>
  );
}