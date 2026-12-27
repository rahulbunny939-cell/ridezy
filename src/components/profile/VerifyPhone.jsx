import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BigInput, Field } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { mobileDigits, validMobile } from "@/lib/trust";
import { whatsappCheck } from "@/lib/verification-fns";
import { givenName, useSaveProfile } from "./use-profile";

// The person sends us a code from their own WhatsApp, which proves the number is theirs.
export default function VerifyPhone({ profile: p }) {
  const check = useServerFn(whatsappCheck);
  const cache = useQueryClient();
  const save = useSaveProfile();
  const [phone, setPhone] = useState(p?.phone || "");
  const [askName] = useState(!givenName(p));
  const [name, setName] = useState("");
  const [session, setSession] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(0);
  const latest = useRef(0);
  const saved = p?.phone;

  // Pick up a code that is still good, also after coming back from WhatsApp.
  useEffect(() => {
    if (!saved) return;
    const resume = () => {
      const id = ++latest.current;
      check({ data: { resume: true } }).then((res) => {
        if (id === latest.current && res.code) setSession(res);
      }).catch(() => { /* A new code can still be made. */ });
    };
    resume();
    window.addEventListener("focus", resume);
    return () => { latest.current++; window.removeEventListener("focus", resume); };
  }, [saved, check]);
  useEffect(() => {
    if (!session) return;
    const tick = () => setLeft(Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [session]);

  async function getCode(e) {
    e?.preventDefault();
    setNote("");
    const number = mobileDigits(phone);
    if (askName && name.trim().length < 2) return setNote("Add your name, so riders know who's coming.");
    if (!validMobile(number)) return setNote("Enter a 10-digit Indian mobile number.");
    setBusy(true);
    try {
      if (number !== saved || askName) await save.mutateAsync({ phone: number, ...(askName && { name: name.trim() }) });
      const res = await check({ data: {} });
      latest.current++;
      if (res.error) setNote(res.error);
      else setSession(res);
    } catch { setNote("Could not make a code. Try again."); }
    finally { setBusy(false); }
  }
  async function confirm() {
    setNote("");
    setBusy(true);
    try {
      const res = await check({ data: { code: session.code } });
      if (!res.verified) return setNote(res.error || "Your message hasn't reached us yet. Send it from this number, then try again.");
      toast.success("Phone verified.");
      await cache.invalidateQueries({ queryKey: ["profile"] });
    } catch { setNote("Could not check your message. Try again."); }
    finally { setBusy(false); }
  }

  const problem = <p role="status" className="mt-3 text-[15px] font-bold text-wrong empty:hidden">{note}</p>;
  if (!session) return (
    <form onSubmit={getCode} noValidate>
      <p className="mt-1.5 text-[15px] text-hint">You need this to ask for a seat.</p>
      {askName && <Field label="Your name"><BigInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} /></Field>}
      <Field label="Mobile number" hint="Use the number you have on WhatsApp."><BigInput value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" autoComplete="tel-national" maxLength={16} /></Field>
      <Button type="submit" variant="brand" size="xl" className="mt-5 w-full" disabled={busy}>{busy ? "Getting your code…" : "Get my code"}</Button>
      {problem}
    </form>
  );
  const over = left === 0;
  return <>
    <p className="mt-1.5 text-[15px] text-hint">Send this code from {saved}. WhatsApp opens with it already typed.</p>
    <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-[14px] bg-hover p-4">
      <strong className="font-heading text-[23px] tracking-[-.02em]">{session.code}</strong>
      <span className="text-[15px] tabular-nums text-hint">{over ? "Expired" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} left`}</span>
    </div>
    {over ? <Button type="button" variant="brand" size="xl" className="mt-3 w-full" disabled={busy} onClick={() => getCode()}>Get a new code</Button> : <>
      <Button asChild variant="brand" size="xl" className="mt-3 w-full">
        <a target="_blank" rel="noopener noreferrer" href={`https://wa.me/${session.support}?text=${encodeURIComponent(`Verify my Ridezy +91 number: ${session.code}`)}`}>Send it on WhatsApp</a>
      </Button>
      <Button type="button" variant="quiet" size="xl" className="mt-2 w-full text-base" disabled={busy} onClick={confirm}>{busy ? "Checking…" : "I've sent it"}</Button>
    </>}
    {problem}
    <button type="button" className="mt-2 min-h-11 font-bold text-jade underline underline-offset-4" onClick={() => { latest.current++; setNote(""); setSession(null); }}>Use another number</button>
  </>;
}
