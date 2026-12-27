import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { EllipsisVertical, Share, SquarePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { isInstalled, isIPhone, showInstallBox, useInstallBox } from "@/lib/install";
import { getAppConfig } from "@/lib/server-fns";
import { cn } from "@/lib/utils";

const HIDDEN = "ridezy_install_dismissed";
const Logo = () => <img src="/icons/icon-192.png" alt="" width="44" height="44" className="h-11 w-11 shrink-0" />;
const STEPS = {
  iPhone: [[Share, "Tap Share in your browser"], [SquarePlus, "Tap Add to Home Screen"], [null, "Open Ridezy from there"]],
  phone: [[EllipsisVertical, "Open your browser's menu"], [SquarePlus, "Tap Install app or Add to Home screen"], [null, "Open Ridezy from there"]],
};

// For browsers that can't show an install box: iPhones always, and Android once the box was closed.
function InstallSteps({ onClose }) {
  const iPhone = isIPhone(), load = useServerFn(getAppConfig);
  const { data } = useQuery({ queryKey: ["app-config"], queryFn: () => load(), enabled: !iPhone });
  return (
    <Popup title={`Add Ridezy to your ${iPhone ? "iPhone" : "phone"}`} onClose={onClose}>
      <ol>
        {STEPS[iPhone ? "iPhone" : "phone"].map(([Icon, text]) => (
          <li key={text} className="flex min-h-[70px] items-center gap-4 border-t border-rule text-lg font-semibold leading-snug">
            {Icon ? <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-hover text-jade"><Icon size={23} aria-hidden="true" /></span> : <Logo />}{text}
          </li>
        ))}
      </ol>
      {data?.apk_download_url && <Button asChild variant="quiet" size="xl" className="mt-2 w-full text-base"><a href={data.apk_download_url} target="_blank" rel="noreferrer">Download the Android app instead</a></Button>}
      <Button type="button" variant="brand" size="xl" className="mt-2 w-full" onClick={onClose}>Got it</Button>
    </Popup>
  );
}

// The "Get the app" row on phones. canHide adds a close button that keeps it away for good.
export default function InstallApp({ canHide, className }) {
  const [show, setShow] = useState(false), [steps, setSteps] = useState(false);
  const box = useInstallBox();
  useEffect(() => {
    let hidden = false;
    try { hidden = canHide && localStorage.getItem(HIDDEN) === "1"; } catch { /* private browsing */ }
    setShow(!isInstalled() && !hidden);
  }, [canHide]);
  if (!show) return null;

  async function install() {
    if (!box) return setSteps(true);
    if (await showInstallBox()) setShow(false);
  }
  function hide() {
    try { localStorage.setItem(HIDDEN, "1"); } catch { /* private browsing */ }
    setShow(false);
  }
  return (
    <section aria-label="Get the app" className={cn("flex items-center gap-3 rounded-[20px] bg-hover p-3 text-ink", className)}>
      <Logo />
      <div className="min-w-0 flex-1 leading-snug">
        <h2 className="![font-family:inherit] !text-[17px] !font-bold !leading-snug !tracking-normal">Get the app</h2>
        <p className="text-[15px] text-hint">Never miss a ride alert</p>
      </div>
      <Button type="button" variant="brand" className="min-h-[46px] rounded-[10px] px-[18px] text-base font-bold" onClick={install}>Install</Button>
      {canHide && <button type="button" aria-label="Hide" onClick={hide} className="-mx-1 grid h-11 w-8 shrink-0 place-items-center text-hint hover:text-ink"><X size={20} /></button>}
      {steps && <InstallSteps onClose={() => setSteps(false)} />}
    </section>
  );
}
