import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BigInput, Field } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { mobileDigits, validMobile } from "@/lib/trust";
import { whatsappCheck } from "@/lib/verification-fns";
import { givenName, useSaveProfile } from "./use-profile";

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
  const [options, setOptions] = useState(null);
  const [otp, setOtp] = useState("");
  useEffect(() => {
    check({data:{options:true}}).then(setOptions).catch(() => setOptions({}));
  }, [check]);

  // Pick up a code that is still good, also after coming back from WhatsApp.
  useEffect(() => {
    if (!saved || !options?.whatsapp || session?.sms) return;
    const resume = () => {
      const id = ++latest.current;
      check({ data: { resume: true } }).then((res) => {
        if (id === latest.current && res.code) setSession(res);
      }).catch(() => { /* A new code can still be made. */ });
    };
    resume();
    window.addEventListener("focus", resume);
    return () => { latest.current++; window.removeEventListener("focus", resume); };
  }, [saved, check, options, session?.sms]);
  useEffect(() => {
    if (!session) return;
    const tick = () => setLeft(Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [session]);

  async function getCode(e, sms = options?.sms) {
    e?.preventDefault();
    setNote("");
    const number = mobileDigits(phone);
    if (askName && name.trim().length < 2) return setNote("Add your name, so riders know who's coming.");
    if (!validMobile(number)) return setNote("Enter a 10-digit Indian mobile number.");
    setBusy(true);
    try {
      if (number !== saved || askName) await save.mutateAsync({ phone: number, ...(askName && { name: name.trim() }) });
      const res = await check({ data: {sms} });
      latest.current++;
      if (res.error) setNote(res.error);
      else if (res.sent) {
        setOtp("");
        setSession({sms:true,number,expiresAt:Date.now()+60000});
      }
      else setSession(res);
    } catch { setNote("Could not make a code. Try again."); }
    finally { setBusy(false); }
  }
  async function confirm() {
    setNote("");
    setBusy(true);
    try {
      const res = await check({ data: session.sms ? {sms:true,otp} : { code: session.code } });
      if (!res.verified) return setNote(res.error || "Your message hasn't reached us yet. Send it from this number, then try again.");
      toast.success("Phone verified.");
      await cache.invalidateQueries({ queryKey: ["profile"] });
    } catch { setNote("Could not verify your number. Try again."); }
    finally { setBusy(false); }
  }

  const problem = <p role="status" className="mt-3 text-[15px] font-bold text-wrong empty:hidden">{note}</p>;
  if (!session) return (
    <form onSubmit={(e)=>getCode(e)} noValidate>
      <p className="mt-1.5 text-[15px] text-hint">You need this to ask for a seat.</p>
      {askName && <Field label="Your name"><BigInput value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} /></Field>}
      <Field label="Mobile number" hint="Enter your 10-digit Indian mobile number."><BigInput value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" autoComplete="tel-national" maxLength={16} /></Field>
      <Button type="submit" variant="brand" size="xl" className="mt-5 w-full" disabled={busy || !options || (!options.sms && !options.whatsapp)}>{busy ? "Getting your code…" : options?.sms ? "Send SMS code" : options?.whatsapp ? "Verify via WhatsApp" : options ? "Verification unavailable" : "Checking availability…"}</Button>
      {options?.sms && options.whatsapp && <Button type="button" variant="quiet" className="mt-2 w-full" disabled={busy} onClick={(e)=>getCode(e,false)}>Verify via WhatsApp</Button>}
      {problem}
    </form>
  );
  const over = left === 0;
  if (session.sms) return <form onSubmit={e=>{e.preventDefault(); if (!busy && otp.length===6) confirm();}}>
    <Field label="SMS verification code" hint={`Enter the six digits sent to +91 ••••••${session.number.slice(-4)}.`}>
      <BigInput value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,"").slice(0,6))}
        inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" />
    </Field>
    <Button type="submit" variant="brand" size="xl" className="mt-5 w-full" disabled={busy || otp.length!==6}>{busy ? "Please wait…" : "Verify number"}</Button>
    {problem}
    <div className="flex justify-between text-sm font-bold text-jade">
      <button type="button" className="min-h-11 disabled:text-hint" disabled={busy || !over} onClick={e=>getCode(e,true)}>{over ? "Resend SMS" : `Resend in ${left}s`}</button>
      <button type="button" disabled={busy} onClick={()=>{setOtp("");setSession(null);setNote("");}}>Change number</button>
    </div>
  </form>;
  return <>
    <p className="mt-1.5 text-[15px] text-hint">Send this code from {saved}. WhatsApp opens with it already typed.</p>
    <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-[14px] bg-hover p-4">
      <strong className="font-heading text-[23px] tracking-[-.02em]">{session.code}</strong>
      <span className="text-[15px] tabular-nums text-hint">{over ? "Expired" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} left`}</span>
    </div>
    {over ? <Button type="button" variant="brand" size="xl" className="mt-3 w-full" disabled={busy} onClick={() => getCode(null,false)}>Get a new code</Button> : <>
      <Button asChild variant="brand" size="xl" className="mt-3 w-full">
        <a target="_blank" rel="noopener noreferrer" href={`https://wa.me/${session.support}?text=${encodeURIComponent(`Verify my Ridezy +91 number: ${session.code}`)}`}>Send it on WhatsApp</a>
      </Button>
      <Button type="button" variant="quiet" size="xl" className="mt-2 w-full text-base" disabled={busy} onClick={confirm}>{busy ? "Checking…" : "I've sent it"}</Button>
    </>}
    {problem}
    <button type="button" className="mt-2 min-h-11 font-bold text-jade underline underline-offset-4" onClick={() => { latest.current++; setNote(""); setSession(null); }}>Use another number</button>
  </>;
}
