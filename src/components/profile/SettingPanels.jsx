import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import LocationAutocomplete from "@/components/locations/LocationAutocomplete";
import { ask } from "@/components/ui/ask";
import { BigInput, BigSelect, Field } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { ToggleRow } from "@/components/ui/toggle-row";
import { deactivateAccount, deleteAccount, sendReferralInvite } from "@/lib/account-fns";
import { COMPANY } from "@/lib/company";
import { unblockUser } from "@/lib/server-fns";
import { shareText } from "@/lib/share";
import { createSupportTicket } from "@/lib/support-fns";
import { alertsHelp } from "@/lib/ride-alerts";
import { mobileDigits, nameLocked, validMobile } from "@/lib/trust";
import { givenName, useSaveProfile } from "./use-profile";

const Hint = ({ children }) => <p className="mt-1.5 text-[15px] text-hint">{children}</p>;
const Problem = ({ children }) => <p role="status" className="mt-3 text-[15px] font-bold text-wrong empty:hidden">{children}</p>;
const Main = (props) => <Button type="button" variant="brand" size="xl" className="mt-5 w-full" {...props} />;
const Second = (props) => <Button type="button" variant="quiet" size="xl" className="mt-2 w-full text-base" {...props} />;

// One part of Profile with its own Save. read gives { changes } to save, or { problem } to show.
function SaveForm({ read, children }) {
  const save = useSaveProfile();
  const [problem, setProblem] = useState("");
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault();
      const { changes, problem: wrong = "" } = read();
      setProblem(wrong);
      if (!wrong) save.mutate(changes, { onSuccess: () => toast.success("Saved.") });
    }}>
      {children}
      <Main type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</Main>
      <Problem>{problem}</Problem>
    </form>
  );
}

export function DetailsPanel({ profile: p }) {
  const [form, setForm] = useState({ name: givenName(p), phone: p?.phone || "", office_name: p?.office_name || "", gender: p?.gender || "", share_direct_calls: p?.share_direct_calls === true });
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const read = () => {
    const phone = mobileDigits(form.phone);
    if (form.name.trim().length < 2) return { problem: "Add your name." };
    if (phone !== (p?.phone || "") && !validMobile(phone)) return { problem: "Enter a 10-digit Indian mobile number." };
    // Someone without a number yet can still save the rest.
    return { changes: { ...form, phone: validMobile(phone) ? phone : undefined } };
  };
  const photo = useSaveProfile();
  const newNumber = mobileDigits(form.phone) !== (p?.phone || "");
  return <>
    {p?.photo_uri && <div className="mt-1.5 text-[15px] text-hint">Confirmed co-riders see your photo until the ride ends.
      <button type="button" disabled={photo.isPending} className="block min-h-11 font-bold text-jade underline underline-offset-4"
        onClick={() => photo.mutate({ photo_uri: "" }, { onSuccess: () => toast.success("Photo removed.") })}>{photo.isPending ? "Removing…" : "Remove photo"}</button>
    </div>}
    <SaveForm read={read}>
      <Field label="Name" hint={nameLocked(p) && (p.pending_documents ? "We're checking your ID, so it can't be changed right now." : "Checked against your ID. To change it, write to us in Help.")}><BigInput value={form.name} disabled={nameLocked(p)} onChange={(e) => set("name")(e.target.value)} autoComplete="name" maxLength={60} /></Field>
      <Field label="Mobile number" hint="A new number needs verifying again."><BigInput value={form.phone} onChange={(e) => set("phone")(e.target.value)} type="tel" autoComplete="tel-national" maxLength={16} /></Field>
      <div className="mt-4 text-[15px]"><strong className="mb-1.5 block">Office or college</strong>
        <LocationAutocomplete value={form.office_name} onChange={set("office_name")} placeholder="Search office or college"
          inputClassName="h-[58px] w-full rounded-[14px] border border-edge bg-paper pl-11 pr-10 text-lg font-medium text-ink" />
      </div>
      <Field label="Gender" hint={p?.gender_verified && "Checked against your ID, so it can't be changed."}>
        <BigSelect value={form.gender} disabled={p?.gender_verified === true} onChange={(e) => set("gender")(e.target.value)}>
          <option value="female">Female</option><option value="male">Male</option><option value="other">Other</option><option value="">Prefer not to say</option>
        </BigSelect>
      </Field>
      {p?.mobile_verified && !newNumber && <ToggleRow title="Direct calls" className="mt-5" checked={form.share_direct_calls} onChange={set("share_direct_calls")}>
        Confirmed co-riders can see and call your number. Always off on women-only rides.
      </ToggleRow>}
    </SaveForm>
  </>;
}

export function EmergencyPanel({ profile: p }) {
  const [number, setNumber] = useState(p?.emergency_contact_number || "");
  const read = () => {
    const digits = number.replace(/[\s()-]/g, "");
    return digits && !/^\+?\d{8,15}$/.test(digits) ? { problem: "Check this number. Use digits only." } : { changes: { emergency_contact_number: digits } };
  };
  return (
    <SaveForm read={read}>
      <Hint>SOS on your trips can call them in one tap.</Hint>
      <Field label="Their mobile number" hint="Only you can see this."><BigInput value={number} onChange={(e) => setNumber(e.target.value)} type="tel" autoComplete="off" placeholder="98765 12345" maxLength={20} /></Field>
    </SaveForm>
  );
}

export function UpiPanel({ profile: p }) {
  const [upi, setUpi] = useState(p?.upi_id || "");
  const read = () => {
    const upi_id = upi.trim();
    return upi_id && !/^[\w.-]{2,}@[\w.-]{2,}$/.test(upi_id) ? { problem: "Check this UPI ID. It looks like name@okhdfcbank." } : { changes: { upi_id } };
  };
  return (
    <SaveForm read={read}>
      <Hint>For when you host. Your riders see it when they pay you.</Hint>
      <Field label="UPI ID"><BigInput value={upi} onChange={(e) => setUpi(e.target.value)} type="email" autoComplete="off" autoCapitalize="none" placeholder="name@okhdfcbank" maxLength={80} /></Field>
    </SaveForm>
  );
}

export function AlertsPanel({ profile: p, device }) {
  const save = useSaveProfile();
  const on = (key) => (save.isPending && key in save.variables ? save.variables[key] : p?.[key] !== false);
  const flip = (key) => (value) => { if (!save.isPending) save.mutate({ [key]: value }); };
  return (
    <div className="mt-2">
      <ToggleRow title="This device" className="border-t-0" checked={device.enabled && device.perm === "granted"} onChange={device.toggleAlerts}>Requests, chat and rides on your route</ToggleRow>
      {!["granted", "default"].includes(device.perm) && <p className="pb-4 text-[15px] font-bold text-wrong">{alertsHelp()}</p>}
      <ToggleRow title="Sound" checked={!device.muted} onChange={device.toggleMute}>A short chime with each alert</ToggleRow>
      <ToggleRow title="WhatsApp" checked={on("whatsapp_alerts")} onChange={flip("whatsapp_alerts")}>Requests, acceptances and cancellations</ToggleRow>
      <ToggleRow title="Email" checked={on("email_alerts")} onChange={flip("email_alerts")}>Updates about your rides</ToggleRow>
      <button type="button" className="min-h-11 font-bold text-jade underline underline-offset-4" onClick={device.test}>Play the sound</button>
    </div>
  );
}

export function InvitePanel({ userId, joined }) {
  const [email, setEmail] = useState("");
  const link = `${window.location.origin}/?ref=${userId}`;
  const text = `Join me on Ridezy. We can share car and bike rides on our route: ${link}`;
  const invite = useServerFn(sendReferralInvite);
  const send = useMutation({
    mutationFn: () => invite({ data: { email: email.trim(), link } }),
    onSuccess: () => { toast.success("Invite sent."); setEmail(""); },
    onError: () => toast.error("Could not send the invite. Check the email address."),
  });
  const copy = () => navigator.clipboard.writeText(link).then(() => toast.success("Link copied."), () => toast.error("Could not copy the link."));
  return <>
    <Hint>{joined ? `${joined} ${joined === 1 ? "person" : "people"} joined with your link.` : "Share your link with people on your route."}</Hint>
    <Button asChild variant="brand" size="xl" className="mt-5 w-full"><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Invite on WhatsApp</a></Button>
    <Second onClick={copy}>Copy link</Second>
    {navigator.share && <Second onClick={() => shareText(text)}>More ways to share</Second>}
    <form onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
      <Field label="Or by email"><BigInput value={email} onChange={(e) => setEmail(e.target.value)} type="email" required placeholder="friend@example.com" /></Field>
      <Second type="submit" disabled={send.isPending}>{send.isPending ? "Sending…" : "Send invite"}</Second>
    </form>
  </>;
}

export function BlockedPanel({ list }) {
  // Blocking again needs an accepted booking, so ask before undoing one.
  const [asking, setAsking] = useState(null);
  const cache = useQueryClient();
  const unblock = useServerFn(unblockUser);
  const undo = useMutation({
    mutationFn: (person) => unblock({ data: { user_id: person.user_id } }),
    onSuccess: (_, person) => {
      toast.success(`${person.name} unblocked.`);
      setAsking(null);
      for (const key of ["blocked-people", "rides", "pillion-requests", "pillions-along"]) cache.invalidateQueries({ queryKey: [key] });
    },
    onError: () => toast.error("Could not unblock this person. Try again."),
  });
  if (list.isError && !list.data) return <><Hint>Your blocked people didn&apos;t load.</Hint><Main onClick={() => list.refetch()}>Try again</Main></>;
  const people = list.data?.items;
  if (!people?.length) return <Hint>{people ? "You haven't blocked anyone." : "Loading…"}</Hint>;
  return <>
    <Hint>You can&apos;t book rides with each other.</Hint>
    <ul className="mt-3.5">
      {people.map((person) => (
        <li key={person.user_id} className="border-t border-rule py-2">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <strong className="min-w-0 [overflow-wrap:anywhere]">{person.name}</strong>
            {asking !== person.user_id && <button type="button" aria-label={`Unblock ${person.name}`} className="min-h-11 shrink-0 font-bold text-jade underline underline-offset-4" onClick={() => setAsking(person.user_id)}>Unblock</button>}
          </div>
          {asking === person.user_id && <div className="pb-2">
            <Main autoFocus className="mt-2 w-full" disabled={undo.isPending} onClick={() => undo.mutate(person)}>{undo.isPending ? "Unblocking…" : "Yes, unblock"}</Main>
            <Second disabled={undo.isPending} onClick={() => setAsking(null)}>Keep blocked</Second>
          </div>}
        </li>
      ))}
    </ul>
  </>;
}

const TOPICS = [
  ["ride_issue", "Rides", "The host starts the ride when you're on board and ends it at your drop-off. You pay after that."],
  ["payment", "Payments", "Pay the host directly, by UPI or cash. A host who wasn't paid can report it within 24 hours."],
  ["verification", "Verification", "A person checks your photos. If one isn't clear, your profile says what to send again."],
  ["safety", "Safety", "In danger, call 112. SOS on your trip has it one tap away. You can report or block someone from the trip too."],
  ["feedback", "Feedback", "Tell us what's working and what isn't."],
];

export function HelpPanel() {
  const [topic, setTopic] = useState(TOPICS[0]);
  const [text, setText] = useState("");
  const ticket = useServerFn(createSupportTicket);
  const send = useMutation({
    mutationFn: () => ticket({ data: { category: topic[0], subject: `Help with: ${topic[1]}`, description: text.trim() } }),
    onSuccess: (res) => {
      if (!res.ok) return toast.error(`You've sent a lot of messages today. Try tomorrow, or email ${COMPANY.email}.`);
      toast.success("Sent. We'll get back to you."); setText("");
    },
    onError: () => toast.error("That didn't send. Try again."),
  });
  return <>
    <div role="group" aria-label="Topic" className="mt-4 flex flex-wrap gap-2">
      {TOPICS.map((t) => <button key={t[0]} type="button" aria-pressed={t === topic} onClick={() => setTopic(t)}
        className={`min-h-11 rounded-xl border px-3.5 text-[15px] font-bold ${t === topic ? "border-ink bg-ink text-paper" : "border-rule hover:border-edge"}`}>{t[1]}</button>)}
    </div>
    <p aria-live="polite" className="mt-4 text-[17px]">{topic[2]}</p>
    <form onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
      <Field label="Still stuck? Tell us what happened">
        <textarea value={text} onChange={(e) => setText(e.target.value)} required maxLength={2000} rows={4} className="block w-full resize-y rounded-[14px] border border-edge bg-paper px-[18px] py-3.5 text-lg font-medium text-ink" />
      </Field>
      <Main type="submit" disabled={send.isPending || !text.trim()}>{send.isPending ? "Sending…" : "Send to Ridezy"}</Main>
    </form>
  </>;
}

export function LeavePanel({ onKeep, onLeft }) {
  const leave = useServerFn(deactivateAccount);
  const go = useMutation({ mutationFn: () => leave({ data: {} }), onSuccess: onLeft, onError: () => toast.error("Could not deactivate your account. Try again.") });
  const remove = useServerFn(deleteAccount);
  const erase = useMutation({
    mutationFn: () => remove({ data: {} }),
    onSuccess: (res) => {
      if (res.ok) onLeft();
      else toast.error(res.reason === "staff" ? "Ask an admin to remove your staff role first." : "Finish and settle your current ride first. If its payment is disputed, contact support.");
    },
    onError: () => toast.error("Your account wasn't fully deleted. Try again."),
  });
  const confirm = async () => {
    if (await ask({ title: "Delete your account?", note: "Your profile, photos and rides are erased. This can't be undone.", yes: "Delete for good", no: "Keep my account", danger: true })) erase.mutate();
  };
  return <>
    <p className="mt-3 text-[17px]">Your rides leave search and you&apos;re signed out. Your details stay saved, and logging in again brings everything back.</p>
    <Main className="mt-5 w-full bg-[#b3261e] hover:bg-[#8f1d17]" disabled={go.isPending} onClick={() => go.mutate()}>{go.isPending ? "Deactivating…" : "Deactivate and sign out"}</Main>
    <Second onClick={onKeep}>Keep my account</Second>
    <h3 className="mt-7 border-t border-rule pt-6 text-lg font-bold">Or delete it for good</h3>
    <p className="mt-1.5 text-[15px] text-hint">This erases your profile, ID photos, messages and rides, and cancels your upcoming trips. People you rode with keep the trip, without your name.</p>
    <button type="button" className="mt-2 min-h-12 font-bold text-wrong disabled:opacity-50" disabled={erase.isPending} onClick={confirm}>{erase.isPending ? "Deleting…" : "Delete my account"}</button>
  </>;
}
