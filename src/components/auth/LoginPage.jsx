import { useEffect, useRef, useState } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthError, GoogleButton, OrDivider, SubmitButton } from "@/components/auth/parts";
import { BigInput } from "@/components/ui/big-input";
import { emailError } from "@/lib/email-code";
import { sendEmailCode, verifyEmailCode, supabase } from "@/lib/supabase";
import { safeReturnTo } from "@/lib/authReturnTo";

const WAIT = 60; // Supabase sends one code per address each minute.
const DIGITS = 6;
const LINK = "min-h-11 font-bold text-jade underline-offset-[3px] hover:underline disabled:font-medium disabled:text-hint disabled:no-underline";

// /login and /register: one emailed code logs in, and a new email gets an account.
// ?returnTo= (or the platform's ?from_url=) is where the visitor goes afterwards.
export function LoginPage() {
  const returnTo = safeReturnTo();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [wait, setWait] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const codeInput = useRef(null);

  // A sign-in link can open in another tab on the same origin.
  useEffect(() => {
    if (!sent || busy || done) return;
    const { data: { subscription } } = supabase().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user?.email?.toLowerCase() === email.trim().toLowerCase()) {
        window.location.replace(returnTo);
      }
    });
    return () => subscription.unsubscribe();
  }, [sent, busy, done, email, returnTo]);

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function send(event) {
    event?.preventDefault();
    setError("");
    setBusy(true);
    try {
      await sendEmailCode(email.trim(), returnTo);
      setSent(true);
      setCode("");
      setWait(WAIT);
    } catch (err) {
      setError(emailError(err));
    } finally {
      setBusy(false);
    }
  }

  // The last digit checks the code; the button is there to try the same one again.
  async function verify(digits) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const needsAuthenticator = await verifyEmailCode(email.trim(), digits);
      setDone(true);
      window.location.replace(needsAuthenticator ? "/mfa?returnTo=" + encodeURIComponent(returnTo) : returnTo);
    } catch (err) {
      setError(emailError(err));
      setBusy(false);
      codeInput.current?.select(); // Typing or pasting now replaces the wrong code.
    }
  }

  function type(event) {
    const digits = event.target.value.replace(/\D/g, "").slice(0, DIGITS);
    setCode(digits);
    setError("");
    if (digits.length === DIGITS && digits !== code) verify(digits);
  }

  if (done) return <AuthLayout title="You're in" subtitle="One moment." ride={1}/>;

  if (sent) return (
    <AuthLayout title="Check your email" ride={error ? 0 : 0.08 + code.length * 0.13} subtitle={<>
      Look for a sign-in email at <strong className="text-ink [overflow-wrap:anywhere]">{email.trim()}</strong>.{" "}
      <button type="button" className={LINK + " -my-[11px] underline"} disabled={busy} onClick={() => { setSent(false); setError(""); }}>Change</button>
    </>}>
      <p className="mt-5 rounded-2xl bg-hover p-4 text-[16px]">Open the latest email and tap <strong>Sign in</strong> in this browser. If you received a link, you don’t need a code.</p>
      <form className="mt-5" onSubmit={(event) => { event.preventDefault(); verify(code); }}>
        <label className="font-bold" htmlFor="login-code">Got a six-digit code instead?</label>
        <div className={"au-code" + (error ? " is-wrong" : "")}>
          <div aria-hidden="true">{Array.from({ length: DIGITS }, (_, i) =>
            <span key={i} className={(i < code.length ? "is-full" : "") + (i === Math.min(code.length, DIGITS - 1) ? " is-next" : "")}>{code[i]}</span>)}</div>
          <input id="login-code" ref={codeInput} inputMode="numeric" autoComplete="one-time-code" autoFocus required readOnly={busy}
            pattern="[0-9]{6}" title="Enter the 6 digits from your email" aria-invalid={!!error} aria-describedby="login-note"
            value={code} onChange={type}/>
        </div>
        <p id="login-note" role={error ? "alert" : undefined}
          className={"mt-3 text-center text-[15px] font-semibold leading-[1.45] min-[1001px]:text-start " + (error ? "text-wrong" : "text-hint")}>{error || "It works for 10 minutes."}</p>
        <SubmitButton busy={busy} busyLabel="Checking...">Log in</SubmitButton>
      </form>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 text-[15px] leading-normal text-hint">
        <span>Not there? Check spam.</span>
        <button type="button" className={LINK} disabled={busy || wait > 0} onClick={() => send()}>{wait ? "Send again in " + wait + "s" : "Send again"}</button>
      </div>
    </AuthLayout>
  );

  return (
    <AuthLayout title="Hop in" ride={0}>
      <div className="mt-7">
        <GoogleButton returnTo={returnTo} onError={setError} />
        <OrDivider />
        <AuthError>{error}</AuthError>
        <form onSubmit={send}>
          <label className="font-bold" htmlFor="login-email">Email</label>
          <BigInput id="login-email" className="mt-2" type="email" autoComplete="email" autoFocus required placeholder="you@example.com"
            value={email} onChange={(e) => setEmail(e.target.value)}/>
          <SubmitButton busy={busy || wait > 0} busyLabel={busy ? "Sending..." : "Try again in " + wait + "s"}>Send sign-in email</SubmitButton>
        </form>
      </div>
      <p className="mt-auto pt-[22px] text-center text-sm leading-normal text-hint min-[601px]:mt-[22px] min-[601px]:pt-0 min-[1001px]:text-start">
        By continuing you agree to the{" "}
        <a href="/terms" target="_blank" rel="noopener" className="font-semibold text-jade underline">terms of use</a>{" "}
        and <a href="/privacy" target="_blank" rel="noopener" className="font-semibold text-jade underline">privacy policy</a>.
      </p>
    </AuthLayout>
  );
}
