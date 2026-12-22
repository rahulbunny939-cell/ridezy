import { useState } from "react";
import { Bell, ListFilter } from "lucide-react";
import PillionRequestModal from "@/components/pillion/PillionRequestModal";

// Unified Pillion Route Broadcast entry: the "Post a Ride Alert / Notify Me"
// button opens the same structured broadcast form as every other alert flow
// (pickup junction, destination, time, urgency, co-rider needs + 2/day cap),
// replacing the old generic one-click "notify-me" subscription.
export default function RideAlertButton({ filters, onShowAll }) {
  const [show, setShow] = useState(false);
  const fromOk = Boolean(filters.from?.trim());
  return (
    <>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => setShow(true)}
          disabled={!fromOk}
          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
        >
          <Bell className="h-3.5 w-3.5" />
          Post a Ride Alert / Notify Me
        </button>
        <button
          type="button"
          onClick={onShowAll}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-[12.5px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
        >
          <ListFilter className="h-3.5 w-3.5" />
          Show All Available Rides
        </button>
      </div>
      {show && (
        <PillionRequestModal
          prefill={{
            from_location: filters.from || "",
            to_location: filters.to || "",
            date: filters.date || "",
            departure_time: "",
            pickup_junction: filters.from || "",
          }}
          onClose={() => setShow(false)}
        />
      )}
    </>
  );
}