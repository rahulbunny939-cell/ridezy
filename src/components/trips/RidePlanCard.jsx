import { Link } from "@tanstack/react-router";
import { Camera, Eye, Pencil, Users } from "lucide-react";

export default function RidePlanCard({ plan, hasPhoto, onEdit }) {
  if (!plan) return null;
  return (
    <div className="rounded-[20px] border border-emerald-100 bg-emerald-50/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-white text-emerald-700 ring-1 ring-emerald-100">
            <Users className="h-4 w-4" />
          </span>
          <p className="font-heading text-[13px] font-semibold text-emerald-900">Ride Plan</p>
          <span className="text-[11.5px] font-medium text-emerald-800/80">
            {plan.coRiders} co-rider{plan.coRiders === 1 ? "" : "s"} · ₹{plan.totalShare} total
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <Eye className="h-3.5 w-3.5" /> {plan.views} views
          </span>
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-emerald-200 hover:text-emerald-700"
          >
            <Pencil className="h-3.5 w-3.5" /> Edit Ride
          </button>
        </div>
      </div>
      {plan.riders.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {plan.riders.map((rider) => (
            <li key={rider.booking_id} className="flex items-center justify-between gap-3 text-[11.5px] text-slate-700">
              <span className="truncate">
                <span className="font-semibold text-slate-900">{rider.name}</span> · {rider.pickup} → {rider.drop}
              </span>
              <span className="font-heading font-semibold text-emerald-700">₹{rider.amount}</span>
            </li>
          ))}
        </ul>
      )}
      {!hasPhoto && (
        <Link
          to="/profile"
          className="mt-3 flex items-center gap-2 rounded-xl bg-white/70 px-3 py-2 text-[11px] text-slate-600 ring-1 ring-slate-200"
        >
          <Camera className="h-3.5 w-3.5 text-emerald-600" />
          Add your profile picture so co-riders can recognise you at pickup.
        </Link>
      )}
    </div>
  );
}