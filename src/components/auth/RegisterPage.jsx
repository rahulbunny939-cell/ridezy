import { checked, supabase } from "@/lib/supabase";
import { Lock, Mail, ScrollText, UserPlus } from "lucide-react";
import { useState } from "react";

import { AuthLayout } from "@/components/auth/AuthLayout";
import { PasswordInput } from "@/components/auth/PasswordInput";

import { AuthError, AuthLink, GoogleButton, OrDivider, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";

import { Label } from "@/components/ui/label";
import { safeReturnTo } from "@/lib/authReturnTo";
import { passwordStrength } from "@/lib/passwords";
import TermsModal from "@/components/profile/TermsModal";

export function RegisterPage() {
  const returnTo = safeReturnTo();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const [step, setStep] = useState("form");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [termsOpen, setTermsOpen] = useState(false);

  async function register(e) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    const weak = passwordStrength(password);
    if (weak) {
      setError(weak);
      return;
    }
    setBusy(true);
    try {
      const { session } = await checked(supabase().auth.signUp({email, password, options: {emailRedirectTo: window.location.origin + returnTo}}));
      if (session) window.location.replace(returnTo);
      else setStep("confirm");
    } catch (err) {
      setError(err.message || "Registration failed");
    } finally {
      setBusy(false);
    }
  }

  if (step === "confirm") return <AuthLayout icon={Mail} title="Check your email" subtitle="Open the confirmation link to finish signing up."><AuthLink to="/login" returnTo={returnTo}>Back to login</AuthLink></AuthLayout>;

  return (
    <AuthLayout icon={UserPlus} title="Create your account" subtitle="Sign up to get started">
      <GoogleButton returnTo={returnTo} onError={setError} />
      <OrDivider />
      <AuthError>{error}</AuthError>
      <form onSubmit={register} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="register-email">Email</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="register-email" type="email" autoComplete="email" autoFocus placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 pl-10" disabled={busy} required />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-password">Password</Label>
          <PasswordInput
            id="register-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="new-password"
            disabled={busy}
            leading={<Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />}
          />
          <p className="text-[11px] text-muted-foreground">Use 8+ characters with a letter and a number. No obvious patterns.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="register-confirm">Confirm password</Label>
          <PasswordInput
            id="register-confirm"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="••••••••"
            autoComplete="new-password"
            disabled={busy}
            leading={<Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />}
          />
        </div>
        <SubmitButton busy={busy} busyLabel="Creating account...">
          Create account
        </SubmitButton>
      </form>
      <p className="mt-4 text-center text-[12px] leading-relaxed text-muted-foreground">
        By continuing you agree to Ridezy's{" "}
        <button type="button" onClick={() => setTermsOpen(true)} className="font-medium text-primary hover:underline">
          Terms, Privacy & Non-Commercial Cost-Sharing Rules
        </button>
        .
      </p>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <AuthLink to="/login" returnTo={returnTo}>
          Log in
        </AuthLink>
      </p>
      <TermsModal open={termsOpen} onClose={() => setTermsOpen(false)} />
    </AuthLayout>
  );
}