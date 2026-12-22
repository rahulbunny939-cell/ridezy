import OfferRideForm from "@/components/offer/OfferRideForm";
import PillionRequestsFeed from "@/components/pillion/PillionRequestsFeed";

export default function OfferPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <div className="rz-page-head mb-3 md:mb-6">
        <p className="hidden md:block text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-700">Offer a ride</p>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight text-slate-900 md:text-[30px]">
          <span className="md:hidden">Offer a ride</span><span className="hidden md:inline">Share your route</span>
        </h1>
        <p className="hidden md:block mt-1.5 max-w-lg text-[13px] leading-relaxed text-slate-500">
          Add your route and the fuel share you'd like. Riders request a seat and you decide who joins.
        </p>
      </div>
      <OfferRideForm />
      <div className="mt-6">
        <PillionRequestsFeed />
      </div>
    </div>
  );
}