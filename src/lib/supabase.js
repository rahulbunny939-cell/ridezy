import { createClient } from '@supabase/supabase-js';
import { sanitizeReturnTo } from './authReturnTo';

let client;
export const url = import.meta.env.VITE_SUPABASE_URL;
export const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const configured = !!(url && key);

export function supabase() {
  if (!configured) throw new Error('Supabase setup is incomplete. Set the project URL and publishable key in .env.local.');
  return client ??= createClient(url, key);
}

export async function checked(request) {
  const { data, error } = await request;
  if (error) throw error;
  return data;
}

export async function signInWithProvider(provider, path) {
  await checked(supabase().auth.signInWithOAuth({
    provider, options: { redirectTo: window.location.origin + sanitizeReturnTo(path) },
  }));
}

export function sendEmailCode(email, path) {
  return checked(supabase().auth.signInWithOtp({
    email, options: { emailRedirectTo: window.location.origin + sanitizeReturnTo(path) },
  }));
}

// Signs in, then says whether this account still needs its authenticator code.
export async function verifyEmailCode(email, token) {
  const auth = supabase().auth;
  await checked(auth.verifyOtp({ email, token, type: 'email' }));
  const level = await checked(auth.mfa.getAuthenticatorAssuranceLevel());
  return level.nextLevel === 'aal2' && level.currentLevel !== 'aal2';
}

export async function sessionUser() {
  if (!configured || typeof window === 'undefined') return null;
  const auth = supabase().auth;
  if (!(await checked(auth.getSession())).session) return null;
  const { user } = await checked(auth.getUser());
  const level = await checked(auth.mfa.getAuthenticatorAssuranceLevel());
  if (level.nextLevel === 'aal2' && level.currentLevel !== 'aal2') return null;
  const { role, suspended_at, suspended_reason } = await checked(supabase().from('ridezy_users').select('role,suspended_at,suspended_reason').eq('id', user.id).single());
  return { id: user.id, email: user.email, full_name: user.user_metadata?.full_name, role, suspended: !!suspended_at, suspendedReason: suspended_reason };
}
