import { toast } from "sonner";
import { useProfile } from "@/components/profile/use-profile";
import { shareText } from "@/lib/share";
import { Phone, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";

export default function EmergencySosModal({ onClose, contactName }) {
  const emergencyContact = useProfile().data?.profile?.emergency_contact_number;
  const shareLocation = () => navigator.geolocation?.getCurrentPosition(({ coords }) => shareText(
    `Ridezy SOS: I'm on a ride with ${contactName || "my Ridezy co-rider"}. I'm here: https://www.google.com/maps?q=${coords.latitude},${coords.longitude}`,
    "Copied. Paste it to someone you trust.",
  ), () => toast.error("Allow location access to share where you are."), { enableHighAccuracy: true, timeout: 10000 });
  const row = "w-full justify-start gap-3 text-left text-base";
  return (
    <Popup title="Emergency SOS" note="Nothing is sent until you choose one." onClose={onClose}>
      <div className="space-y-2">
        <Button asChild variant="danger" size="xl" className="w-full justify-start gap-3"><a href="tel:112"><Phone aria-hidden="true" />Call 112, emergency</a></Button>
        <Button asChild variant="quiet" size="xl" className={row}><a href="tel:100"><Phone aria-hidden="true" />Call 100, police</a></Button>
        <Button type="button" variant="quiet" size="xl" className={row} onClick={shareLocation}><MapPin aria-hidden="true" />Send where I am now</Button>
        {emergencyContact && <Button asChild variant="quiet" size="xl" className={row}><a href={`tel:${emergencyContact}`}><Phone aria-hidden="true" />Call my contact, {emergencyContact}</a></Button>}
      </div>
    </Popup>
  );
}
