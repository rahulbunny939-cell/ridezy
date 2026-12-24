import { createHmac, timingSafeEqual } from 'node:crypto';

export function inboundCodes(raw, signature, env) {
  if (!env.WHATSAPP_APP_SECRET || !env.WHATSAPP_PHONE_NUMBER_ID || !/^sha256=[a-f0-9]{64}$/.test(signature || '')) return null;
  const digest = createHmac('sha256',env.WHATSAPP_APP_SECRET).update(raw).digest();
  if (!timingSafeEqual(digest,Buffer.from(signature.slice(7),'hex'))) return null;
  let data;
  try {data=JSON.parse(raw);} catch {return null;}
  if(!Array.isArray(data?.entry))return null;
  const codes = [];
  for (const entry of data.entry || []) for (const {value} of entry.changes || []) {
    if (value?.metadata?.phone_number_id !== env.WHATSAPP_PHONE_NUMBER_ID) continue;
    for (const message of value.messages || []) {
      const code = /^Verify my Ridezy \+91 number: (RIDEZY-[A-Z0-9]{6})$/.exec(message.text?.body?.trim())?.[1];
      if (code && /^91[6-9]\d{9}$/.test(message.from)) codes.push({phone:message.from,code});
    }
  }
  return codes;
}

export async function receiveWhatsApp(request) {
  const raw = await request.text();
  const codes = inboundCodes(raw,request.headers.get('x-hub-signature-256'),process.env);
  if (!codes) return new Response('Forbidden',{status:403});
  if(!codes.length)return new Response('OK');
  const { serverClient } = await import('./database.server');
  for (const {code,phone} of codes) {
    const {error} = await serverClient().from('ridezy_wa_sessions').update({received:true})
      .eq('code',code).eq('phone',phone).gt('expires_at',new Date().toISOString());
    if (error) return new Response('Unavailable',{status:503});
  }
  return new Response('OK');
}
