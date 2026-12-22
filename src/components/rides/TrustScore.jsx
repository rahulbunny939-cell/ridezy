import { Star } from "lucide-react";

export default function TrustScore({ rating, completedRides, lowCancellation, size = "sm" }) {
  const r = Number(rating) || 0;
  const stars = Math.round(r);
  const star = size === "lg" ? "h-4 w-4" : "h-3.5 w-3.5";
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <span className="inline-flex items-center gap-1">
        {r > 0 ? (
          <>
            {[1, 2, 3, 4, 5].map((i) => (
              <Star
                key={i}
                className={`${star} ${i <= stars ? "fill-amber-400 text-amber-400" : "text-slate-300"}`}
              />
            ))}
            <span className="ml-1 text-[11px] font-semibold text-slate-700">{r.toFixed(1)}</span>
          </>
        ) : (
          <span className="text-[11px] font-medium text-slate-400">New rider</span>
        )}
      </span>
      <span className="text-[11px] text-slate-500">{completedRides || 0} completed</span>
      {lowCancellation && r > 0 && (
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-100">
          Low Cancellation
        </span>
      )}
    </div>
  );
}