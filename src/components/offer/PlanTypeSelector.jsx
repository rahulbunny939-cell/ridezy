import { CalendarDays, Repeat } from "lucide-react";

export default function PlanTypeSelector({ value, onChange, disableDaily = false, dayCount = 6 }) {
  const opts = [
    { value: "daily_commute", label: "Daily Commute", hint: dayCount === 7 ? "Every day" : dayCount + (dayCount === 1 ? " day selected" : " days selected"), icon: Repeat },
    { value: "one_time", label: "One-Time / Custom", hint: "Single trip", icon: CalendarDays },
  ];
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {opts.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            disabled={disableDaily && o.value === "daily_commute"}
            onClick={() => { if (disableDaily && o.value === "daily_commute") return; onChange(o.value); }}
            className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
              active
                ? "border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600/20"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <o.icon className={`h-5 w-5 ${active ? "text-emerald-700" : "text-slate-400"}`} />
            <span>
              <span className={`block text-[13px] font-semibold ${active ? "text-emerald-800" : "text-slate-700"}`}>
                {o.label}
              </span>
              <span className="block text-[11px] text-slate-500">{o.hint}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}