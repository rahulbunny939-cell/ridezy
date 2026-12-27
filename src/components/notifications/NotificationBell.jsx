import {useNavigate} from "@tanstack/react-router";
import {toast} from "sonner";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell } from "lucide-react";
import { ToggleRow } from "@/components/ui/toggle-row";
import { getNotifications, markNotificationsRead } from "@/lib/server-fns";
import { alertsHelp, resumeAlerts, useRideAlerts, showSwNotification } from "@/lib/ride-alerts";
import { playChime } from "@/lib/chime";

export default function NotificationBell() {
  const navigate=useNavigate();
  function openItem(n){
    if(n.event==="message")return setOpen(true); // Read here: there is no trip behind it.
    if(n.event==="admin"){setOpen(false);return navigate({to:"/admin"});}
    setOpen(false);
    const detail={booking:n.booking_id || n.booking,panel:n.event};
    navigate({to:"/trips"}).then(()=>window.dispatchEvent(new CustomEvent("ridezy-trip",{detail})));
  }
  useEffect(()=>{
    if(window.location.hash==="#alerts")setOpen(true); // From an alert without a trip.
    resumeAlerts();
    if(!("serviceWorker" in navigator))return;
    navigator.serviceWorker.register("/sw.js").catch(()=>{});
    const receive=e=>{if(e.data?.kind==="open-trip")e.data.booking || e.data.event==="admin" ? openItem(e.data) : setOpen(true);
      if(e.data?.kind==="refresh")queryClient.invalidateQueries({queryKey:["notifications"]});};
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
        <div role="region" aria-label="Notifications" className="z-50 overflow-hidden rounded-[18px] border border-rule bg-paper text-base leading-normal text-ink shadow-[0_12px_36px_#102e2924] max-md:fixed max-md:inset-x-3 max-md:top-[74px] md:absolute md:right-0 md:mt-3 md:w-[360px]">
          <div className="max-h-[min(420px,52dvh)] overflow-y-auto overscroll-contain">
            {items.length === 0 ? <p className="px-5 py-6 text-hint">No notifications yet.</p>
              : items.map((n) => <button type="button" key={n.id} onClick={()=>openItem(n)} className="flex w-full gap-3 border-b border-rule px-5 py-3.5 text-left last:border-0 hover:bg-hover">
                <span className="min-w-0 flex-1"><strong className="block leading-tight">{n.title}</strong><span className="mt-1 block text-[15px] text-hint">{n.body}</span></span>
                {!n.read && <i role="img" aria-label="New" className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-sun"/>}
              </button>)}
          </div>
          <div className="border-t border-rule px-5">
            <ToggleRow title="Ride alerts" checked={alerts.enabled && alerts.perm === "granted"} onChange={()=>{ if(!alerts.busy) alerts.toggleAlerts(); }} className="border-0">{alerts.busy ? "Turning on…" : "On this device, for requests, chat and trips"}</ToggleRow>
            {!["granted","default"].includes(alerts.perm) && <p className="pb-4 text-[15px] text-wrong">{alertsHelp()}</p>}
            <ToggleRow title="Sound" checked={!alerts.muted} onChange={alerts.toggleMute}>Plays when something new arrives</ToggleRow>
            <button type="button" onClick={alerts.test} className="mb-2 min-h-11 font-bold text-jade underline underline-offset-4">Play the sound</button>
          </div>
        </div>
      )}
    </div>
  );
}
