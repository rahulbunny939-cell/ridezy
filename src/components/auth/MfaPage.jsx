import { useState } from 'react';
import { AuthLayout } from './AuthLayout';
import { AuthError, SubmitButton } from './parts';
import { BigInput } from '@/components/ui/big-input';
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
  return <AuthLayout title="Verify your sign-in" subtitle="Enter your authenticator code">
    <form onSubmit={verify} className="mt-7">
      <AuthError>{error}</AuthError>
      <BigInput inputMode="numeric" name="code" aria-label="Authenticator code" autoComplete="one-time-code" pattern="[0-9]{6}" required />
      <SubmitButton busy={busy} busyLabel="Verifying…">Verify</SubmitButton>
    </form>
  </AuthLayout>;
}
