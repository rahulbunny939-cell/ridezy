import OfferRideForm from "@/components/offer/OfferRideForm";
import PillionRequestsFeed from "@/components/pillion/PillionRequestsFeed";
import "@/offer.css";

export default function OfferPage() {
  return (
    <div>
      <div className="of-head">
        <h1>Offer a ride</h1>
        <p>You&apos;re driving anyway. Tell us the trip, then approve who joins.</p>
      </div>
      <OfferRideForm />
      <div className="of-requests"><PillionRequestsFeed /></div>
    </div>
  );
}
