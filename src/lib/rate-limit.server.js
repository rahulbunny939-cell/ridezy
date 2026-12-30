import { createHash } from 'node:crypto';

// True while this visitor is inside the limit. The address is only ever stored scrambled.
export async function withinLimit(client, name, address, limit, seconds, failClosed = false) {
  // One IPv6 connection owns a whole block of addresses, so count the block.
  const who = address?.includes(':') ? address.split(':').slice(0, 4).join(':') : address || 'unknown';
  const key = name + ':' + createHash('sha256').update((process.env.SUPABASE_SECRET_KEY || '') + who).digest('hex');
  const { data, error } = await client.rpc('ridezy_within_limit', { p_key: key, p_limit: limit, p_seconds: seconds });
  // A broken counter must not take search down with it.
  if (error) console.warn('Rate limit check failed', error.code || error.message);
  return error ? !failClosed : data;
}
