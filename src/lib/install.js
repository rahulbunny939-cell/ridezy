import { useSyncExternalStore } from "react";

// Chrome offers the install box once, soon after the page opens, so it's caught here and kept until someone taps Install.
let box = null;
const watching = new Set();
const keep = (next) => { box = next; watching.forEach((tell) => tell()); };
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); keep(e); });
  window.addEventListener("appinstalled", () => keep(null));
}
const watch = (tell) => { watching.add(tell); return () => watching.delete(tell); };

export const useInstallBox = () => useSyncExternalStore(watch, () => box, () => null);

// True once installed. Each box can be shown only once.
export async function showInstallBox() {
  const asking = box;
  keep(null);
  asking.prompt();
  return (await asking.userChoice).outcome === "accepted";
}

export const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const isIPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
