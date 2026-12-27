import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { ALERTS_ASK, alertsAsked, enableAlerts, needsHomeScreen } from "@/lib/ride-alerts";

const TITLES = { booked: "Know when your host replies", offered: "Know when someone asks for a seat" };

// Offers alerts right after someone books or offers a ride.
export default function AlertsPrompt() {
  const [why, setWhy] = useState(null);
  useEffect(() => {
    const open = (e) => { alertsAsked(); setWhy(e.detail); };
    window.addEventListener(ALERTS_ASK, open);
    return () => window.removeEventListener(ALERTS_ASK, open);
  }, []);
  if (!why) return null;
  const close = () => setWhy(null), home = needsHomeScreen();
  return (
    <Popup title={TITLES[why]} onClose={close} note={home
      ? "On iPhone, tap Share, then Add to Home Screen. Open Ridezy from there and turn on alerts in Profile."
      : "Get alerts on this device, even when Ridezy is closed. You can turn them off in Profile."}>
      {home ? <Button type="button" variant="brand" size="xl" className="w-full" onClick={close}>Got it</Button> : <>
        <Button type="button" variant="brand" size="xl" className="w-full" onClick={() => { enableAlerts(); close(); }}>Turn on alerts</Button>
        <Button type="button" variant="quiet" size="xl" className="mt-2 w-full text-base" onClick={close}>Not now</Button>
      </>}
    </Popup>
  );
}
