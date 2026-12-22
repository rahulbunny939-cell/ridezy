import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Share, X } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { getAppConfig } from "@/lib/server-fns";

// Dismissible "Install Ridezy App on Your Phone" banner shown only in a mobile
// browser (display-mode: browser). Android Chrome uses beforeinstallprompt;
// iPhone Safari shows a 2-step "Tap Share → Add to Home Screen" guide. The
// Android APK download URL comes from the shared AppConfig record so it is
// live for every visitor across devices (Admin-configurable).
function isMobileBrowser() {
  if (typeof window === "undefined") return false;
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  if (standalone) return false;
  return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
}

export default function InstallBanner() {
  const [show, setShow] = useState(false);
  const [deferred, setDeferred] = useState(null);
  const [isIOS, setIsIOS] = useState(false);
  const getConfig = useServerFn(getAppConfig);
  const { data: config } = useQuery({
    queryKey: ["app-config"],
    queryFn: () => getConfig({ data: {} }),
  });

  useEffect(() => {
    if (!isMobileBrowser()) return;
    if (localStorage.getItem("ridezy_install_dismissed") === "1") return;
    const ua = navigator.userAgent || "";
    const ios = /iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS/i.test(ua);
    setIsIOS(ios);
    const onPrompt = (e) => {
      e.preventDefault();
      setDeferred(e);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    setShow(true);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!show) return null;
  const apkUrl = config?.apk_download_url || "";

  const install = async () => {
    if (deferred) {
      deferred.prompt();
      try {
        await deferred.userChoice;
      } catch {}
      setDeferred(null);
      setShow(false);
    } else if (apkUrl) {
      window.open(apkUrl, "_blank", "noopener");
    }
  };

  const dismiss = () => {
    localStorage.setItem("ridezy_install_dismissed", "1");
    setShow(false);
  };

  return (
    <div className="md:hidden">
      <div className="mx-auto max-w-6xl px-4 pt-3">
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-700 text-white">
            <Download className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-semibold text-emerald-900">Install Ridezy App on Your Phone</p>
            {isIOS ? (
              <p className="text-[11px] leading-snug text-emerald-800/80">
                <Share className="mr-0.5 inline h-3 w-3 align-text-bottom" /> Step 1: Tap Share → Step 2: Add to Home Screen.
              </p>
            ) : deferred ? (
              <p className="text-[11px] leading-snug text-emerald-800/80">Tap Install to add Ridezy to your home screen.</p>
            ) : (
              <p className="text-[11px] leading-snug text-emerald-800/80">
                Browser menu → Add to Home Screen{apkUrl ? ", or download the APK below." : "."}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {(deferred || apkUrl) && (
              <button
                type="button"
                onClick={install}
                className="rounded-full bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white"
              >
                {deferred ? "Install" : "Download APK"}
              </button>
            )}
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss"
              className="grid h-7 w-7 place-items-center rounded-full text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}