import { useState } from "react";
import { QrCode } from "lucide-react";

export default function UpiQrModal({ total, onClose, onPaid, paying, upiId, driverName }) {
  const amount = Number(total) || 0;
  const [qrFailed, setQrFailed] = useState(false);
  const pa = (upiId || "").trim() || "ridezy@upi";
  const pn = encodeURIComponent(driverName || "Ridezy Host");
  const upi = `upi://pay?pa=${pa}&pn=${pn}&am=${amount.toFixed(2)}&cu=INR`;
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=${encodeURIComponent(upi)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-emerald-600/60 px-4 py-6 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div className="w-full max-w-sm rounded-3xl bg-white p-5 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 ring-1 ring-emerald-100">
          <QrCode className="h-5 w-5 text-emerald-700" />
        </div>
        <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700">Pay Host via UPI QR</p>
        <h3 className="mt-1 font-heading text-lg font-semibold text-slate-900">₹{amount}</h3>
        <p className="mt-0.5 text-[11px] text-slate-500">To {pa}</p>

        <div className="mt-4 overflow-hidden rounded-2xl bg-white p-3 ring-1 ring-slate-200">
          {qrFailed ? (
            <div className="mx-auto grid h-52 w-52 place-items-center rounded-xl bg-slate-50 px-4 text-center text-[11px] leading-relaxed text-slate-500">
              QR couldn't load. Pay ₹{amount.toFixed(2)} to <span className="font-semibold text-slate-700">{pa}</span> via any UPI app.
            </div>
          ) : (
            <img src={qr} alt="Ridezy UPI QR" width={208} height={208} className="mx-auto block h-52 w-52" onError={() => setQrFailed(true)} />
          )}
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
          Scan with any UPI app. The exact amount auto-fills on scanning — the host's mobile number stays private.
        </p>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-slate-200 bg-white py-2.5 text-[12.5px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onPaid}
            disabled={paying}
            className="flex-1 rounded-full bg-emerald-700 py-2.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
          >
            {paying ? "Marking…" : "I've Paid"}
          </button>
        </div>
      </div>
    </div>
  );
}