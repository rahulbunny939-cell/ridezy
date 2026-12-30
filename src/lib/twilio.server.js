import { withinLimit } from './rate-limit.server.js';

export function smsReady(env = process.env) {
  return /^AC[0-9a-f]{32}$/i.test(env.TWILIO_ACCOUNT_SID) &&
    /^VA[0-9a-f]{32}$/i.test(env.TWILIO_VERIFY_SERVICE_SID) && !!env.TWILIO_AUTH_TOKEN?.trim();
}

const unavailable = {error:'SMS verification is unavailable. Please try again later.'};
const invalid = {error:'Incorrect or expired code. Check your SMS or request a new code.'};

export async function verifySms(client, uid, phone, code, env = process.env, request = fetch) {
  if (!smsReady(env) || !/^[6-9]\d{9}$/.test(phone)) return unavailable;
  const to = '+91' + phone;
  const sid = env.TWILIO_VERIFY_SERVICE_SID;
  const sessions = () => client.from('ridezy_wa_sessions');
  const active = () => sessions().select('code').eq('user_id',uid).eq('phone',to.slice(1))
    .like('code','VE%').gt('expires_at',new Date().toISOString()).maybeSingle();
  const {data:session,error} = await active();
  if (error) return unavailable;
  if (code && (!session || !/^\d{6}$/.test(code))) return invalid;
  const limits = code ? [['check',uid,5,600],['number-check',phone,10,600]] :
    [['cooldown',uid,1,60],['user',uid,5,3600],['number',phone,5,3600],['total','all',100,3600]];
  for (const [name,key,max,seconds] of limits) {
    if (!await withinLimit(client,'sms-'+name,key,max,seconds,true))
      return {error:'Too many attempts. Wait before trying again.'};
  }
  const path = code ? 'VerificationCheck' : 'Verifications';
  const credentials = Buffer.from(env.TWILIO_ACCOUNT_SID + ':' + env.TWILIO_AUTH_TOKEN).toString('base64');
  let response, result;
  try {
    response = await request('https://verify.twilio.com/v2/Services/'+sid+'/'+path,{
      method:'POST', headers:{Authorization:'Basic '+credentials},
      body:new URLSearchParams(code ? {VerificationSid:session.code,Code:code} : {To:to,Channel:'sms'}),
      signal:AbortSignal.timeout(12000), redirect:'error'
    });
    result = await response.json();
  } catch { return unavailable; }
  if (!response.ok) {
    if (result.code === 21608) return {error:'This trial account can only send to numbers verified in Twilio.'};
    if (response.status === 429) return {error:'SMS limit reached. Try again later.'};
    return code && response.status === 404 ? invalid : unavailable;
  }
  if (result.to !== to || result.service_sid !== sid || !/^VE[0-9a-f]{32}$/i.test(result.sid)) return unavailable;
  if (!code) {
    if (result.status !== 'pending') return unavailable;
    // Reuse the private challenge table. Only the provider reference is stored.
    const {error} = await sessions().upsert({user_id:uid,phone:to.slice(1),code:result.sid,
      received:false,expires_at:new Date(Date.now()+600000).toISOString()});
    return error ? unavailable : {sent:true};
  }
  if (result.sid !== session.code || result.status !== 'approved') return invalid;
  const {error:failed} = await sessions().update({received:true}).eq('user_id',uid)
    .eq('code',session.code).eq('phone',to.slice(1));
  if (failed) return unavailable;
  const confirmed = await client.rpc('ridezy_confirm_phone',{uid,challenge:session.code});
  return confirmed.data === true && !confirmed.error ? {verified:true} : invalid;
}
