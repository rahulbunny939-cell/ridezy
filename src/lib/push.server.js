import { COMPANY } from './company.js';

const checked = async (request) => { const { data, error } = await request; if (error) throw error; return data; };
const env = () => process.env;
export const pushReady = () => Boolean(env().RIDEZY_PUSH_PUBLIC_KEY && env().RIDEZY_PUSH_PRIVATE_KEY);

// The services browsers really use. The server never calls any other address someone sends in.
const SERVICES = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com)$/;
export function pushAddress(value) {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === 'https:' && !url.port && !url.username && !url.password && SERVICES.test(url.hostname);
}

// Anyone near the phone can read a lock screen, so replies and staff alerts only say that there is something.
const PRIVATE = new Set(['support', 'admin']);
export const alertFor = ({ title, body, event, bookingId, rideId }) => ({ title, body: PRIVATE.has(event) ? 'Open Ridezy to read it.' : body,
  event, booking: bookingId || '', tag: bookingId || rideId || '' });

// Minutes later these are wrong, so a phone that was off doesn't show them. The rest wait up to a day.
const MOMENT = new Set(['heading']);
export async function sendToDevices(client, devices, alert) {
  if (!devices.length || !pushReady()) return;
  const { generateRequestDetails } = await import('web-push');
  const vapidDetails = { subject: `mailto:${COMPANY.email}`, publicKey: env().RIDEZY_PUSH_PUBLIC_KEY, privateKey: env().RIDEZY_PUSH_PRIVATE_KEY };
  const gone = [];
  await Promise.all(devices.map(async ({ endpoint, p256dh, auth }) => {
    try {
      const { headers, body } = generateRequestDetails({ endpoint, keys: { p256dh, auth } }, JSON.stringify(alert),
        { vapidDetails, TTL: MOMENT.has(alert.event) ? 900 : 86400, urgency: alert.event === 'message' ? 'normal' : 'high' });
      delete headers['Content-Length'];
      const { ok, status } = await fetch(endpoint, { method: 'POST', headers, body, redirect: 'error', signal: AbortSignal.timeout(5000) });
      if (status === 404 || status === 410) gone.push(endpoint);
      else if (!ok) console.warn('Device alert refused', status);
    } catch { console.warn('Device alert failed'); }
  }));
  if (gone.length) await checked(client.from('ridezy_devices').delete().in('endpoint', gone));
}

export async function pushTo(client, userId, alert) {
  if (!pushReady()) return;
  await sendToDevices(client, await checked(client.from('ridezy_devices').select('endpoint,p256dh,auth').eq('user_id', userId)), alert);
}
