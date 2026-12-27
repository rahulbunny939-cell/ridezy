import { useState, useCallback } from "react";
import { toast } from "sonner";
import { isChimeMuted, setChimeMuted, testChime } from "@/lib/chime";
import { forgetDevice, pushKey, saveDevice } from "@/lib/device-fns";

const ENABLED_KEY = "ridezy_alerts_enabled", ASKED_KEY = "ridezy_alerts_asked";
const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private browsing */ } };

export const isAlertsEnabled = () => read(ENABLED_KEY) === "1";
export const alertsPermission = () => (typeof Notification !== "undefined" ? Notification.permission : "unsupported");
// iPhones only allow alerts once Ridezy is on the Home Screen.
export const needsHomeScreen = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone;

// Why alerts can't be turned on here, and what to do about it.
export const alertsHelp = () => (needsHomeScreen() ? "On iPhone, tap Share, then Add to Home Screen, and open Ridezy from there."
  : alertsPermission() === "unsupported" ? "This browser can't show alerts. Try Chrome." : "Alerts are blocked. Allow notifications for Ridezy in your browser's site settings.");

async function swRegistration() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    await navigator.serviceWorker.register("/sw.js");
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

const toKey = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const sameKey = (buffer, key) => !!buffer && new Uint8Array(buffer).join() === key.join();

// True once the server can reach this device itself. The page then leaves system alerts to the server.
let connected = false;

// Signs this browser up for alerts that arrive while Ridezy is closed. Safe to run on every visit: browsers change the address now and then.
export async function connectDevice() {
  const registration = await swRegistration();
  if (!registration?.pushManager) return false;
  const { key } = await pushKey();
  if (!key) return false;
  const wanted = toKey(key);
  let sub = await registration.pushManager.getSubscription();
  if (sub && !sameKey(sub.options.applicationServerKey, wanted)) { await sub.unsubscribe(); sub = null; }
  sub ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted });
  const { endpoint, keys } = sub.toJSON();
  connected = (await saveDevice({ data: { endpoint, p256dh: keys.p256dh, auth: keys.auth } })).ok;
  return connected;
}

// Unsubscribing alone already stops alerts, so signing out is safe even when the server can't be reached.
export async function disconnectDevice() {
  connected = false;
  try {
    const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
    if (!sub) return;
    await Promise.allSettled([sub.unsubscribe(), Promise.race([forgetDevice({ data: { endpoint: sub.endpoint } }), new Promise((next) => setTimeout(next, 3000))])]);
  } catch { /* nothing was set up here */ }
}

export const resumeAlerts = () => { if (isAlertsEnabled() && alertsPermission() === "granted") connectDevice().catch(() => {}); };

// Must be called straight from a tap: browsers ignore the question otherwise.
export async function enableAlerts() {
  if (typeof Notification === "undefined") return { ok: false };
  if (await Notification.requestPermission() !== "granted") return { ok: false };
  write(ENABLED_KEY, "1");
  if (!await connectDevice().catch(() => false)) toast.info("Alerts are on, but only while Ridezy is open.");
  return { ok: true };
}

export function disableAlerts() {
  write(ENABLED_KEY, "0");
  return disconnectDevice();
}

// Asks once, after someone books or offers a ride: that's when an alert is worth having.
export const ALERTS_ASK = "ridezy-ask-alerts";
export function offerAlerts(why) {
  if (isAlertsEnabled() || read(ASKED_KEY) || !(alertsPermission() === "default" || needsHomeScreen())) return;
  window.dispatchEvent(new CustomEvent(ALERTS_ASK, { detail: why }));
}
export const alertsAsked = () => write(ASKED_KEY, "1");

// Shows a system alert from the page itself, through the service worker.
export async function postAlert(message) {
  if (!message.close && (!isAlertsEnabled() || alertsPermission() !== "granted")) return;
  const registration = await swRegistration();
  registration?.active?.postMessage(message);
}

export function showSwNotification(n) {
  if (connected) return;
  return postAlert({ kind: "alert", title: n.title, body: n.body, tag: n.booking_id || n.ride_id || n.id, booking: n.booking_id, event: n.event });
}

// Shared by the bell, Profile and the question after booking.
export function useRideAlerts() {
  const [enabled, setEnabled] = useState(isAlertsEnabled());
  const [muted, setMuted] = useState(isChimeMuted());
  const [perm, setPerm] = useState(alertsPermission());
  const [busy, setBusy] = useState(false);

  const toggleAlerts = useCallback(async () => {
    if (isAlertsEnabled() && alertsPermission() === "granted") {
      setEnabled(false);
      disableAlerts();
      return;
    }
    setBusy(true);
    const res = await enableAlerts();
    setBusy(false);
    setPerm(alertsPermission());
    setEnabled(res.ok);
  }, []);

  const toggleMute = useCallback(() => {
    setChimeMuted(!muted);
    setMuted(!muted);
  }, [muted]);

  return { enabled, muted, perm, busy, toggleAlerts, toggleMute, test: testChime };
}
