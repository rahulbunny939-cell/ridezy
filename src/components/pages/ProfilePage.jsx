import { useEffect, useState } from "react";
import { Camera } from "lucide-react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertsPanel, BlockedPanel, DetailsPanel, EmergencyPanel, HelpPanel, InvitePanel, LeavePanel, UpiPanel } from "@/components/profile/SettingPanels";
import SettingRow from "@/components/profile/SettingRow";
import VerifyCard from "@/components/profile/VerifyCard";
import VerifyPapers from "@/components/profile/VerifyPapers";
import VerifyPhone from "@/components/profile/VerifyPhone";
import { givenName, useProfile, useSaveProfile } from "@/components/profile/use-profile";
import { Button } from "@/components/ui/button";
import { SidePanel } from "@/components/ui/side-panel";
import { usePhone } from "@/hooks/use-phone";
import { useAuth } from "@/lib/AuthContext";
import { initials, spacedPhone } from "@/lib/format";
import { PHOTO_TYPES, uploadPhoto } from "@/lib/private-photo";
import { useRideAlerts } from "@/lib/ride-alerts";
import { listBlockedPeople } from "@/lib/server-fns";
import { shareText } from "@/lib/share";
import { verifyStep } from "@/lib/trust";

const PANELS = ["verify", "details", "sos", "upi", "alerts", "invite", "blocked", "help", "leave"];
const LINK = "min-h-11 font-bold hover:text-jade";

function Avatar({ name, url }) {
  const save = useSaveProfile();
  const [busy, setBusy] = useState(false);
  async function pick(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      await save.mutateAsync({ photo_uri: await uploadPhoto(file) });
      toast.success("Photo saved. Confirmed co-riders see it until the ride ends.");
    } catch { toast.error("Could not save this photo. Use a JPG, PNG or WebP under 10 MB."); }
    finally { setBusy(false); }
  }
  return (
    <label className="relative grid h-[68px] w-[68px] shrink-0 cursor-pointer place-items-center rounded-full bg-leaf/10 font-heading text-[22px] font-bold !text-jade focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-sun md:h-[76px] md:w-[76px] md:text-[26px]">
      <input type="file" accept={PHOTO_TYPES} aria-label={url ? "Change your photo" : "Add your photo"} className="sr-only" disabled={busy} onChange={pick} />
      {url ? <img src={url} alt="" className={`h-full w-full rounded-full object-cover ${busy ? "opacity-50" : ""}`} /> : initials(name) || "R"}
      <span aria-hidden="true" className="absolute -bottom-1.5 -right-2 grid h-[34px] w-[34px] place-items-center rounded-full border-[3px] border-paper bg-ink text-paper"><Camera size={16} /></span>
    </label>
  );
}

export default function ProfilePage() {
  const { logout, user } = useAuth();
  const { data, isLoading, isError, refetch } = useProfile();
  const loadBlocked = useServerFn(listBlockedPeople);
  const blocked = useQuery({ queryKey: ["blocked-people"], queryFn: () => loadBlocked({ data: {} }) });
  const device = useRideAlerts();
  const phone = usePhone();
  const [part, setPart] = useState("verify");
  const [sheet, setSheet] = useState(false);
  const open = (next) => { setPart(next); setSheet(true); };

  // This page stays mounted behind the others. Links like /profile#help open their part.
  const { pathname, hash } = useRouterState({ select: (s) => s.location });
  const here = pathname.startsWith("/profile");
  useEffect(() => {
    if (!here) setSheet(false);
    else if (PANELS.includes(hash)) { setPart(hash); setSheet(true); }
  }, [here, hash]);

  if (isLoading) return <div role="status" aria-label="Loading your profile" className="max-w-[620px]"><div className="h-[76px] w-2/3 animate-pulse rounded-[18px] bg-hover" />{[0, 1, 2, 3].map((i) => <div key={i} className="mt-4 h-16 animate-pulse rounded-[18px] bg-hover" />)}</div>;
  if (isError && !data) return <div className="max-w-[440px]"><p className="mb-5 text-[17px] text-hint">Your profile didn&apos;t load.</p><Button type="button" variant="brand" size="xl" className="w-full" onClick={() => refetch()}>Try again</Button><button type="button" className={`${LINK} mt-3`} onClick={() => logout()}>Sign out</button></div>;

  const p = data?.profile, stats = data?.stats ?? {};
  const name = givenName(p);
  const step = verifyStep(p), review = p?.pending_documents, again = !review && [1, 2].includes(step) && p?.review_reason;
  const joined = Number(p?.friends_referred) || 0;
  const co2 = Math.round(stats.sharedKm * 0.21); // About 0.21 kg for each km not driven alone.
  const facts = [stats.rating > 0 && `★ ${stats.rating.toFixed(1)}`, stats.completedRides ? `${stats.completedRides} ${stats.completedRides === 1 ? "ride" : "rides"}` : "No rides yet", stats.lowCancellation && "rarely cancels"].filter(Boolean).join(", ");
  const alerts = [device.enabled && device.perm === "granted" && "device", p?.whatsapp_alerts !== false && "WhatsApp", p?.email_alerts !== false && "email"].filter(Boolean).join(", ");
  const paper = ["", "photo ID", "licence"][step];
  const card = review ? { title: "In review", tag: "We'll alert you" } : step === 3 ? { title: "You can host", tag: "Verified" }
    : { title: step ? again ? `Send your ${paper} again` : `Next: ${paper}` : "Verify your phone", tag: step ? "Add" : "Start", need: true };

  const rows = [
    ["details", "Your details", spacedPhone(p?.phone) || "Not added"],
    ["sos", "Emergency contact", spacedPhone(p?.emergency_contact_number) || "Add", !p?.emergency_contact_number],
    ["upi", "UPI ID", p?.upi_id || "Not added"],
    ["alerts", "Alerts", alerts ? alerts[0].toUpperCase() + alerts.slice(1) : "Off"],
    ["invite", "Invite friends", joined ? `${joined} joined` : ""],
    ["blocked", "Blocked people", blocked.data ? blocked.data.items.length || "None" : ""],
    ["help", "Help", ""],
  ];
  const verify = review ? ["In review", <div key="review">
    <p className="mt-3 text-[17px]">We&apos;re checking your {review.tier === 3 ? "licence and vehicle" : "photo ID"}. You&apos;ll get an alert when it&apos;s done.</p>
    <p className="mt-3 text-[15px] text-hint">If a photo isn&apos;t clear, we&apos;ll say here what to send again.</p>
  </div>] : [
    ["Verify your phone", <VerifyPhone key="phone" profile={p} />],
    ["Add a photo ID", <VerifyPapers key="id" reason={again} />],
    ["Add your licence", <VerifyPapers key="host" host reason={again} />],
    ["You can host", <div key="done"><p className="mt-3 text-[17px]">Your phone, photo ID, licence and vehicle are checked.</p><Button asChild variant="brand" size="xl" className="mt-5 w-full"><Link to="/offer">Offer a ride</Link></Button></div>],
  ][step];
  const [title, panel] = {
    verify,
    details: ["Your details", <DetailsPanel key="details" profile={p} />],
    sos: ["Emergency contact", <EmergencyPanel key="sos" profile={p} />],
    upi: ["Get paid by UPI", <UpiPanel key="upi" profile={p} />],
    alerts: ["Alerts", <AlertsPanel key="alerts" profile={p} device={device} />],
    invite: ["Invite friends", <InvitePanel key="invite" userId={user?.id} joined={joined} />],
    blocked: ["Blocked people", <BlockedPanel key="blocked" list={blocked} />],
    help: ["Help", <HelpPanel key="help" />],
    leave: ["Leave Ridezy?", <LeavePanel key="leave" onKeep={() => { setPart("verify"); setSheet(false); }} onLeft={() => logout().catch(() => window.location.replace("/"))} />],
  }[part];

  return (
    <div className="text-base leading-normal text-ink [&_:focus-visible]:outline-sun">
      <div className="flex items-center gap-4 md:px-[18px]">
        <Avatar name={name} url={data?.photoUrl} />
        <div className="min-w-0">
          <h1 className="font-heading text-[27px] font-bold leading-tight tracking-[-.05em] [overflow-wrap:anywhere] md:text-4xl">{name || "Your profile"}</h1>
          <p className="mt-1 text-[15px] text-hint">{facts}</p>
        </div>
      </div>

      <div className="mt-5 grid items-start gap-[clamp(24px,4vw,48px)] md:mt-7 md:grid-cols-[minmax(0,1fr)_clamp(340px,40%,448px)]">
        <section aria-label="Profile settings" className="min-w-0">
          <VerifyCard {...card} step={step} selected={!phone && part === "verify"} onSelect={() => open("verify")} />
          {stats.sharedKm > 0 && <div className="flex items-center justify-between gap-3.5 pb-4 pt-2 md:px-[18px]">
            <p className="text-[15px] text-hint"><strong className="block font-heading text-xl tracking-[-.035em] text-ink">{stats.sharedKm} km shared</strong>About {co2} kg less CO₂</p>
            <button type="button" className="min-h-11 font-bold text-jade underline underline-offset-4"
              onClick={() => shareText(`I've shared ${stats.sharedKm} km on Ridezy. That's about ${co2} kg less CO₂. ${window.location.origin}`)}>Share</button>
          </div>}
          {rows.map(([id, text, value, need]) => <SettingRow key={id} title={text} value={value} need={need} selected={!phone && part === id} onSelect={() => open(id)} />)}
          <div className="flex flex-wrap gap-x-7 border-t border-rule pt-3 md:px-[18px]">
            <button type="button" className={LINK} onClick={() => logout()}>Sign out</button>
            <Link to="/terms" className={`${LINK} inline-flex items-center`}>Terms</Link>
            <Link to="/privacy" className={`${LINK} inline-flex items-center`}>Privacy policy</Link>
            <button type="button" className="min-h-11 font-bold text-wrong" onClick={() => open("leave")}>Deactivate or delete</button>
          </div>
        </section>
        <SidePanel label={title} title={title} open={here && sheet} onOpenChange={setSheet}>
          <div className="p-5 text-base leading-normal text-ink md:p-6">
            <h2 className="pr-14 font-heading text-[26px] font-bold leading-tight tracking-[-.045em] md:pr-0">{title}</h2>
            {panel}
          </div>
        </SidePanel>
      </div>
    </div>
  );
}
