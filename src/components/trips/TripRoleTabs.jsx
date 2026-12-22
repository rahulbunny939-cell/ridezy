export default function TripRoleTabs({ value, onChange, ridingPending = 0, hostingPending = 0 }) {
  const tabs = [
    { id: "hosting", label: "Hosting (Driver)", pending: hostingPending },
    { id: "riding", label: "Riding (Pillion)", pending: ridingPending },
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-semibold transition-colors ${
            value === t.id
              ? "bg-emerald-600 text-white"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          {t.label}
          {t.pending > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                value === t.id ? "bg-white/20 text-white" : "bg-amber-100 text-amber-700"
              }`}
            >
              {t.pending}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}