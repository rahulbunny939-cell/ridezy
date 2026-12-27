import { createMiddleware } from '@tanstack/react-start';
import { getRequest, setResponseStatus } from '@tanstack/react-start/server';
import { checked, supabase } from './supabase';

const SUSPENDED = 'This account is suspended';

export const authMiddleware = createMiddleware({ type: 'function' })
  .client(async ({ next }) => {
    const { session } = await checked(supabase().auth.getSession());
    try {
      return await next({ headers: session ? { Authorization: 'Bearer ' + session.access_token } : {} });
    } catch (error) {
      // Suspended while the app was open: loading again shows why.
      if (error?.message === SUSPENDED) window.location.reload();
      throw error;
    }
  });

export const requireUser = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const { authenticate } = await import('./database.server');
  const session = await authenticate(getRequest().headers.get('Authorization'));
  if (!session) {
    setResponseStatus(401);
    throw new Error('Sign in to continue');
  }
  if (session.suspended) {
    setResponseStatus(403);
    throw new Error(SUSPENDED);
  }
  return next({ context: session });
});
