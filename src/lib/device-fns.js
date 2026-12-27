import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from './auth-middleware';
import { pushAddress, pushReady } from './push.server.js';
import { checked } from './supabase';

// The public half of the key pair. Browsers need it to accept alerts from Ridezy and nobody else.
export const pushKey = createServerFn({ method: 'POST' }).middleware([requireUser])
.handler(async () => ({ key: pushReady() ? process.env.RIDEZY_PUSH_PUBLIC_KEY : '' }));

const endpoint = z.string().max(1000);
const secret = z.string().regex(/^[\w-]{16,120}=*$/);
export const saveDevice = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({ endpoint, p256dh: secret, auth: secret }))
.handler(async ({ data, context }) => {
  if (!pushAddress(data.endpoint)) return { ok: false };
  await checked(context.client.rpc('ridezy_save_device', { p_user: context.user.id, p_endpoint: data.endpoint, p_p256dh: data.p256dh, p_auth: data.auth }));
  return { ok: true };
});

export const forgetDevice = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({ endpoint }))
.handler(async ({ data, context }) => {
  await checked(context.client.from('ridezy_devices').delete().eq('endpoint', data.endpoint).eq('user_id', context.user.id));
  return { ok: true };
});
