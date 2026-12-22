import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { segmentQuote } from "@/lib/ride-segments";

export default function SegmentPicker({ ride, initial, onClose, onConfirm, requesting }) {
  const stops = ride.route_stops;
  const [start, setStart] = useState(initial?.start ?? 0);
  const [end, setEnd] = useState(initial?.end ?? stops.length - 1);
  const quote = segmentQuote(ride, start, end);
  const field = "mt-1 block h-12 w-full min-w-0 truncate rounded-xl border border-slate-200 bg-white px-3 text-base focus:ring-2 focus:ring-emerald-600";
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[92vw] max-w-md overflow-y-auto rounded-2xl p-5">
      <DialogTitle>Choose your stops</DialogTitle>
      <DialogDescription>Pay for the part of the route you travel. Stops are listed in driving order.</DialogDescription>
      <label className="min-w-0 text-sm font-semibold">Pickup
        <select className={field} value={start} onChange={e => {
          const next = Number(e.target.value);
          setStart(next);
          if (next >= end) setEnd(next + 1);
        }}>
          {stops.slice(0,-1).map((p,i) => <option key={i} value={i}>{p.label}</option>)}
        </select>
      </label>
      <label className="min-w-0 text-sm font-semibold">Drop-off
        <select className={field} value={end} onChange={e => setEnd(Number(e.target.value))}>
          {stops.map((p,i) => i > start && <option key={i} value={i}>
            {p.label}{segmentQuote(ride,start,i)?.seats ? "" : " (full)"}
          </option>)}
        </select>
      </label>
      <div aria-live="polite" className="rz-fare-summary rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span>Your fare</span><strong className="text-2xl">&#8377;{quote.price}</strong>
        </div>
        <p className="mt-1 text-sm">{quote.metres < 1000 ? quote.metres + " m" : (quote.metres / 1000).toFixed(1) + " km"} &middot; {quote.seats} {quote.seats === 1 ? "seat" : "seats"} available</p>
        {!quote.seats && <p className="mt-2 text-sm">This section is full. Choose different stops.</p>}
      </div>
      <button type="button" className="min-h-12 rounded-xl bg-emerald-700 font-semibold text-white disabled:opacity-50"
        disabled={requesting || !quote.seats} onClick={() => onConfirm({pickup_index:start,drop_index:end,expected_price:quote.price})}>
        Request seat &middot; &#8377;{quote.price}
      </button>
    </DialogContent>
  </Dialog>;
}
