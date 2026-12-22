import { useState } from 'react';
import { Shield } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { AuthError, SubmitButton } from './parts';
import { checked, supabase } from '@/lib/supabase';
import { safeReturnTo } from '@/lib/authReturnTo';

export function MfaPage() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function verify(event) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get('code');
    setBusy(true);
    try {
      const mfa = supabase().auth.mfa;
      const { totp } = await checked(mfa.listFactors());
      if (!totp.length) throw new Error('Sign in with an account that has an authenticator configured.');
      await checked(mfa.challengeAndVerify({ factorId: totp[0].id, code }));
      window.location.replace(safeReturnTo());
    } catch (err) { setError(err.message); setBusy(false); }
  }
  return <AuthLayout icon={Shield} title="Verify your sign-in" subtitle="Enter your authenticator code">
    <form onSubmit={verify} className="space-y-4">
      <AuthError>{error}</AuthError>
      <input className="w-full rounded border p-3" name="code" aria-label="Authenticator code" autoComplete="one-time-code" pattern="[0-9]{6}" required />
      <SubmitButton busy={busy} busyLabel="Verifying…">Verify</SubmitButton>
    </form>
  </AuthLayout>;
}
