import { CalendarDays, Download } from "lucide-react";
import { buildGoogleCalendarLink, downloadIcs } from "@/lib/calendar-utils";

export default function CalendarSync({ ride, pickupJunction = "", coRiderName = "" }) {
  const gcal = buildGoogleCalendarLink(ride, pickupJunction, coRiderName);
  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={gcal}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-emerald-200 hover:text-emerald-700"
      >
        <CalendarDays className="h-3.5 w-3.5" />
        Add to Google Calendar
      </a>
      <button
        type="button"
        onClick={() => downloadIcs(ride, pickupJunction, coRiderName)}
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-emerald-200 hover:text-emerald-700"
      >
        <Download className="h-3.5 w-3.5" />
        Download .ics reminder
      </button>
    </div>
  );
}