import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { renderSVG } from "uqr";
import { toast } from "sonner";
import { BigInput, Field } from "@/components/ui/big-input";
import { checked, supabase } from "@/lib/supabase";
import ListState from "./ListState";
import { Answers, Note } from "./parts";

// A half-finished try is removed first, so only one code is ever waiting.
async function newCode() {
  const { mfa } = supabase().auth;
  const { all } = await checked(mfa.listFactors());
  for (const f of all) if (f.factor_type === "totp" && f.status !== "verified") await checked(mfa.unenroll({ factorId: f.id }));
  const { id, totp } = await checked(mfa.enroll({ factorType: "totp", friendlyName: "Ridezy", issuer: "Ridezy" }));
  return { id, uri: totp.uri, secret: totp.secret };
}

// Adds an authenticator app to this account. Logging in then asks for its 6 digits too.
export default function SecondStep({ onDone, onBack }) {
  const cache = useQueryClient();
  // Kept as it is while the person switches to their authenticator app and back.
  const setup = useQuery({ queryKey: ["second-step"], queryFn: newCode, staleTime: Infinity, gcTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const [digits, setDigits] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const turnOn = async () => {
    setBusy(true); setWrong(false);
    try {
      await checked(supabase().auth.mfa.challengeAndVerify({ factorId: setup.data.id, code: digits }));
      toast.success("Second login step is on.");
      cache.invalidateQueries({ queryKey: ["admin"] });
      onDone?.();
    } catch { setWrong(true); setBusy(false); }
  };
  return (
    <div className="mt-4">
      <ListState query={setup} items={[1]}>
        <p>Scan this with an authenticator app, like Google Authenticator, then type the 6 digits it shows.</p>
        <img src={`data:image/svg+xml,${encodeURIComponent(renderSVG(setup.data?.uri || " ", { border: 2 }))}`} alt="Setup code for your authenticator app" width={184} height={184} className="mt-4 rounded-[14px] border border-rule bg-white p-1" />
        <a href={setup.data?.uri} className="mt-2 inline-flex min-h-11 items-center font-bold text-jade underline underline-offset-4 md:hidden">On this phone? Open my authenticator app</a>
        <Note>Can&apos;t scan it? Type this key: <strong className="text-ink [overflow-wrap:anywhere]">{setup.data?.secret}</strong></Note>
        <Field label="6-digit code"><BigInput inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={digits} onChange={(e) => setDigits(e.target.value.replace(/\D/g, ""))} /></Field>
        {wrong && <p role="alert" className="mt-2 text-[15px] font-bold text-wrong">That code didn&apos;t work. Type the newest one.</p>}
        <Answers busy={busy} yes={["Turn on", turnOn, digits.length !== 6]} no={["Go back", onBack]} />
      </ListState>
    </div>
  );
}
