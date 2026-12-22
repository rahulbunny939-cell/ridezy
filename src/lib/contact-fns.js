import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from './auth-middleware';
import { contact } from './contact.server';

const ids = z.object({ rideId: z.string().uuid(), bookingId: z.string().uuid() });

export const callOptions = createServerFn({ method: 'POST' })
  .middleware([requireUser]).validator(ids)
  .handler(({ context, data }) => contact(context, data, 'options'));

export const initiateMaskedBridgeCall = createServerFn({ method: 'POST' })
  .middleware([requireUser]).validator(ids)
  .handler(({ context, data }) => contact(context, data, 'bridge'));

export const directDial = createServerFn({ method: 'POST' })
  .middleware([requireUser]).validator(ids)
  .handler(({ context, data }) => contact(context, data, 'dial'));
