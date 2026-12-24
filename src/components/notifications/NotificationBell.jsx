import {useNavigate} from "@tanstack/react-router";
import {toast} from "sonner";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, BellOff, Volume2, VolumeX } from "lucide-react";
import { getNotifications, markNotificationsRead } from "@/lib/server-fns";
import { useRideAlerts, showSwNotification } from "@/lib/ride-alerts";
import { playChime } from "@/lib/chime";

export default function NotificationBell() {
  const navigate=useNavigate();
  const [ios,setIos]=useState(false);
  function openItem(n){
    setOpen(false);
    const detail={booking:n.booking_id || n.booking,panel:n.event || n.panel};
    navigate({to:"/trips"}).then(()=>window.dispatchEvent(new CustomEvent("ridezy-trip",{detail})));
  }
  useEffect(()=>{
    if(/iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone && !localStorage.getItem("ridezy-ios-dismiss"))setIos(true);
    if(!("serviceWorker" in navigator))return;
    navigator.serviceWorker.register("/sw.js").catch(()=>{});
    const receive=e=>{if(e.data?.kind==="open-trip")openItem(e.data);};
    navigator.serviceWorker.addEventListener("message",receive);
    return ()=>navigator.serviceWorker.removeEventListener("message",receive);
  },[]);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const queryClient = useQueryClient();
  const fetch = useServerFn(getNotifications);
  const markRead = useServerFn(markNotificationsRead);
  const alerts = useRideAlerts();
  const prevUnread = useRef(null);

  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => fetch({ data: {} }),
    refetchInterval: 15000,
    refetchIntervalInBackground:true,
  });
  const unread = data?.unread ?? 0;
  const items = data?.items ?? [];

  // New notification arrived: play the Ridezy chime + fire a system notification.
  useEffect(() => {
    if(!data)return;
    if(prevUnread.current) {
      const recent=items.filter(n=>!n.read && !prevUnread.current.has(n.id));
      if(recent.length && !alerts.muted) playChime();
      for(const n of recent.reverse()){
        toast(n.title,{description:n.body,action:{label:"Open",onClick:()=>openItem(n)}});
        showSwNotification(n);
      }
    }
    prevUnread.current=new Set(items.map(n=>n.id));
  },[data]);

  useEffect(() => {
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      try {
        await markRead({ data: {} });
        queryClient.invalidateQueries({ queryKey: ["notifications"] });
      } catch {}
    }
  };

  return (
    <div className="relative" ref={ref}>
      {ios && <aside className="fixed inset-x-3 top-20 z-50 flex items-center gap-2 rounded-xl bg-emerald-900 p-3 text-xs text-white">Tap Share &rarr; Add to Home Screen for instant iPhone ride alerts<button type="button" aria-label="Dismiss" onClick={()=>{setIos(false);localStorage.setItem("ridezy-ios-dismiss","1");}}>&times;</button></aside>}
      <button
        type="button"
        onClick={toggle}
        aria-label="Notifications"
        className="relative grid h-9 w-9 place-items-center rounded-full border border-slate-200 text-slate-600 transition-colors hover:border-emerald-300 hover:text-emerald-700"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white ring-2 ring-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute -right-10 sm:right-0 z-50 mt-3 w-80 max-w-[90vw] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="font-heading text-[13px] font-semibold text-slate-900">Notifications</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={alerts.toggleAlerts}
                disabled={alerts.busy}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold ring-1 transition-colors ${
                  alerts.enabled
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                    : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                {alerts.enabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                {alerts.enabled ? "Alerts On" : alerts.busy ? "Enabling…" : "Enable Alerts"}
              </button>
              <button
                type="button"
                onClick={alerts.test}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200 transition-colors hover:bg-slate-50"
              >
                <Volume2 className="h-3.5 w-3.5" /> Test Sound
              </button>
              <button
                type="button"
                onClick={alerts.toggleMute}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold ring-1 transition-colors ${
                  alerts.muted
                    ? "bg-slate-100 text-slate-500 ring-slate-200"
                    : "bg-emerald-50 text-emerald-700 ring-emerald-200"
                }`}
              >
                {alerts.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                {alerts.muted ? "Muted" : "Sound On"}
              </button>
            </div>
            {alerts.enabled && alerts.perm !== "granted" && (
              <p className="mt-2 text-[10.5px] text-amber-600">
                Notification permission is blocked — enable it in your browser site settings to get system alerts.
              </p>
            )}
          </div>
          <div className="max-h-[45vh] overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-6 text-center text-[12px] text-slate-400">No notifications yet.</p>
            ) : (
              items.map((n) => (
                <button type="button" onClick={()=>openItem(n)}
                  key={n.id}
                  className={`block w-full select-none text-left border-b border-slate-50 px-4 py-3 ${n.read ? "" : "bg-emerald-50/40"}`}
                >
                  <p className="text-sm font-semibold text-slate-800">{n.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">{n.body}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}