const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function WeeklyTripStrip({ dates = [] }) {
  const today = new Date();
  const dow = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((dow + 6) % 7));
  const iso = (d) => d.toISOString().slice(0, 10);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
  const set = new Set((dates || []).map((d) => String(d || "").slice(0, 10)));
  const todayIso = iso(today);
  return (
    <div className="flex gap-2 overflow-x-auto no-scrollbar">
      {week.map((d, i) => {
        const has = set.has(iso(d));
        const isToday = iso(d) === todayIso;
        return (
          <div
            key={i}
            className={`flex min-w-[54px] flex-col items-center rounded-2xl border px-2.5 py-2.5 ${
              has ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-500"
            } ${isToday ? "ring-1 ring-emerald-400" : ""}`}
          >
            <span className="text-[10px] font-semibold uppercase tracking-wide">{DAYS[i]}</span>
            <span className="mt-0.5 font-heading text-[15px] font-semibold">{d.getDate()}</span>
            <span className={`mt-1 h-1.5 w-1.5 rounded-full ${has ? "bg-emerald-500" : "bg-slate-200"}`} />
          </div>
        );
      })}
    </div>
  );
}