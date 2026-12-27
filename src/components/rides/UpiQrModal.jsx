import { renderSVG } from "uqr";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { upiLink } from "@/lib/upi";

// The code is drawn here, so nobody else sees the host's UPI ID or the amount.
export default function UpiQrModal({ total, onClose, onPaid, paying, upiId, driverName }) {
  const name = driverName || "your host";
  const link = upiLink(upiId, driverName, total);
  if (!link) return <Popup title="No UPI ID yet" note={`Ask ${name} how they'd like to be paid.`} onClose={onClose} />;
  return (
    <Popup title={`Pay ₹${total}`} note={`To ${name}, ${upiId.trim()}`} onClose={onClose}>
      <div className="grid place-items-center rounded-[14px] border border-rule bg-white p-3">
        <img src={`data:image/svg+xml,${encodeURIComponent(renderSVG(link, { border: 2 }))}`} alt={`UPI QR code for ₹${total}`} width={224} height={224} className="h-56 w-56" />
      </div>
      <p className="mt-3 text-[15px] text-hint">Scan it with any UPI app. The amount is already filled in.</p>
      <Button type="button" variant="brand" size="xl" className="mt-4 w-full" disabled={paying} onClick={onPaid}>{paying ? "Saving…" : `I paid ₹${total}`}</Button>
    </Popup>
  );
}
