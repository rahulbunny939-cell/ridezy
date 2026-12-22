import { ScrollText, X } from "lucide-react";

// Terms of Service, Privacy Policy & Non-Commercial Cost-Sharing Rules modal.
export default function TermsModal({ open, onClose }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-emerald-600/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-[24px] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-50 ring-1 ring-emerald-100">
              <ScrollText className="h-5 w-5 text-emerald-700" />
            </span>
            <div>
              <h2 className="font-heading text-[16px] font-semibold text-slate-900">Terms, Privacy & Cost-Sharing Rules</h2>
              <p className="text-[11px] text-slate-500">Ridezy is a private, non-commercial expense-sharing platform.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-[12.5px] leading-relaxed text-slate-600">
          <section>
            <h3 className="font-heading text-[13px] font-semibold text-slate-900">1. Non-commercial cost sharing</h3>
            <p className="mt-1">Ridezy connects private white-board vehicle owners with fellow commuters to split fuel and toll expenses fairly. Ridezy is <strong>not</strong> a taxi or commercial cab service. Hosts use their own personal vehicles only; no commercial or rented-fleet operations are allowed.</p>
          </section>
          <section>
            <h3 className="font-heading text-[13px] font-semibold text-slate-900">2. Ride caps</h3>
            <p className="mt-1">Hosts may publish a maximum of 2–4 rides per day. Fares reflect a direct fuel-share for the pickup-to-drop route — there is no profit, surge pricing or platform subscription.</p>
          </section>
          <section>
            <h3 className="font-heading text-[13px] font-semibold text-slate-900">3. No Aadhaar</h3>
            <p className="mt-1">Ridezy never asks for or stores your Aadhaar number. Verification uses a Driving Licence, Vehicle RC, or Company/College ID only, all held privately in the Ridezy database.</p>
          </section>
          <section>
            <h3 className="font-heading text-[13px] font-semibold text-slate-900">4. Contact privacy</h3>
            <p className="mt-1">Phone numbers stay hidden in chat and masked calls. Direct dialing shares your verified number only with confirmed co-riders when you opt in, except on Women-Only rides. Direct calls may show the caller's number. Your UPI ID can be shared with an accepted rider for payment.</p>
          </section>
          <section>
            <h3 className="font-heading text-[13px] font-semibold text-slate-900">5. Conduct & safety</h3>
            <p className="mt-1">Be punctual (a 5-minute junction grace rule applies), follow on-route pickup-only rules, and use the Emergency SOS and Report/Block tools if anything feels unsafe. No-shows are tracked; accounts with 3+ no-shows are flagged for review.</p>
          </section>
          <section>
            <h3 className="font-heading text-[13px] font-semibold text-slate-900">6. Your data</h3>
            <p className="mt-1">Your profile, documents and trip history stay private. You may deactivate your account anytime; your details are preserved and restored on re-login.</p>
          </section>
          <p className="rounded-2xl bg-emerald-50 px-3.5 py-2.5 text-[11px] text-emerald-800 ring-1 ring-emerald-100">
            Official site: https://ridezy.live · Support: support@ridezy.live. Ridezy never collects or stores Aadhaar numbers.
          </p>
          <p className="rounded-2xl bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-500">
            By continuing to use Ridezy you agree to these rules. Ridezy reserves the right to update this policy.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-2xl bg-emerald-600 py-3 font-heading text-[13px] font-semibold text-white transition-colors hover:bg-emerald-700"
        >
          I understand
        </button>
      </div>
    </div>
  );
}