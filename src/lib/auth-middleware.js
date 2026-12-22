import { createMiddleware } from '@tanstack/react-start';
import { getRequest, setResponseStatus } from '@tanstack/react-start/server';
import { checked, supabase } from './supabase';

export const authMiddleware = createMiddleware({ type: 'function' })
  .client(async ({ next }) => {
    const { session } = await checked(supabase().auth.getSession());
    return next({ headers: session ? { Authorization: 'Bearer ' + session.access_token } : {} });
  });

export const requireUser = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const { authenticate } = await import('./database.server');
  const session = await authenticate(getRequest().headers.get('Authorization'));
  if (!session) {
    setResponseStatus(401);
    throw new Error('Sign in to continue');
  }
  return next({ context: session });
});
