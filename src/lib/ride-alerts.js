import { useState, useCallback } from "react";
import { isChimeMuted, setChimeMuted, testChime } from "@/lib/chime";

const ENABLED_KEY = "ridezy_alerts_enabled";

export const isAlertsEnabled = () => {
  try {
    return localStorage.getItem(ENABLED_KEY) === "1";
  } catch {
    return false;
  }
};

export const alertsPermission = () =>
  typeof Notification !== "undefined" ? Notification.permission : "denied";

// Request OS notification permission and persist the user's opt-in.
export async function enableAlerts() {
  if (typeof Notification === "undefined") return { ok: false, reason: "unsupported" };
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return { ok: false, reason: "denied" };
  try {
    localStorage.setItem(ENABLED_KEY, "1");
  } catch {}
  return { ok: true };
}

export function disableAlerts() {
  try {
    localStorage.setItem(ENABLED_KEY, "0");
  } catch {}
}

async function swRegistration() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    await navigator.serviceWorker.register("/sw.js"); return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

// Fire a system notification via the service worker (preferred) with a fallback
// to a plain Notification. Only fires when the user has opted in + granted.
export async function postAlert(message) {
  if (!message.close && (!isAlertsEnabled() || typeof Notification === "undefined" || Notification.permission !== "granted")) return;
  const registration = await swRegistration();
  registration?.active?.postMessage(message);
}

export function showSwNotification(n) {
  return postAlert({kind:'alert',title:n.title,body:n.body,rideId:n.ride_id || n.id,booking:n.booking_id,panel:n.event});
}

// Shared hook used by the bell drawer and the Profile Ride Alerts card.
export function useRideAlerts() {
  const [enabled, setEnabled] = useState(isAlertsEnabled());
  const [muted, setMuted] = useState(isChimeMuted());
  const [perm, setPerm] = useState(alertsPermission());
  const [busy, setBusy] = useState(false);

  const toggleAlerts = useCallback(async () => {
    if (enabled) {
      disableAlerts();
      setEnabled(false);
      return;
    }
    setBusy(true);
    const res = await enableAlerts();
    setBusy(false);
    setPerm(alertsPermission());
    if (res.ok) setEnabled(true);
  }, [enabled]);

  const toggleMute = useCallback(() => {
    setChimeMuted(!muted);
    setMuted(!muted);
  }, [muted]);

  return { enabled, muted, perm, busy, toggleAlerts, toggleMute, test: testChime };
}