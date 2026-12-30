import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from './auth-middleware';
import { checked } from './supabase';
import { basicVerified, personVerified, PHOTO_IDS, validMobile } from './trust';
import { normalizePlate,validateRC,validateDL } from './indian-docs';
import { indiaTime } from './departure';
import { notify } from './ride-events.server';
import { smsReady, verifySms } from './twilio.server';

const mine = async ctx => (await ctx.scoped.entities.Profile.filter({user_id:ctx.user.id}))[0];
export const whatsappCheck = createServerFn({method:'POST'}).middleware([requireUser])
.validator(z.object({resume:z.boolean().optional(),code:z.string().regex(/^RIDEZY-[A-Z0-9]{6}$/).optional(),
  sms:z.boolean().optional(),otp:z.string().regex(/^\d{6}$/).optional(),options:z.boolean().optional()}))
.handler(async({context:ctx,data})=>{
  if (data.options) return {sms:smsReady(), whatsapp:!!(process.env.RIDEZY_SUPPORT_WHATSAPP &&
    process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN)};
  const p = await mine(ctx);
  if (!p || !validMobile(p.phone) || !ctx.user.email) return {error:'Save your profile with a valid Indian number first.'};
  if (data.code) return {verified: await checked(ctx.client.rpc('ridezy_confirm_phone',{uid:ctx.user.id,challenge:data.code}))};
  // A suspended person can't come back on the same number with a new email.
  const holders = await ctx.db.entities.Profile.filter({phone:p.phone,mobile_verified:true});
  const others = holders.map(h=>h.user_id).filter(id=>id && id!==ctx.user.id);
  if (others.length && (await ctx.db.entities.User.filter({id:{$in:others}})).some(u=>u.suspended_at))
    return {error:"This number can't be used. Write to support if you need help."};
  if (data.sms) return verifySms(ctx.client,ctx.user.id,p.phone,data.otp);
  const support = process.env.RIDEZY_SUPPORT_WHATSAPP?.replace(/\D/g,'');
  if (!/^\d{10,15}$/.test(support || '') || !process.env.WHATSAPP_APP_SECRET || !process.env.WHATSAPP_PHONE_NUMBER_ID ||
      !process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) return {error:"Phone verification isn't open yet. Your number is saved."};
  if(data.resume){
    const active=await checked(ctx.client.from('ridezy_wa_sessions').select('code,expires_at,received').like('code','RIDEZY-%')
      .eq('user_id',ctx.user.id).eq('phone','91'+p.phone).gt('expires_at',new Date().toISOString()).maybeSingle());
    return active ? {code:active.code,expiresAt:Date.parse(active.expires_at),received:active.received,support} : {};
  }
  const expiresAt=Date.now()+600000;
  const code = 'RIDEZY-'+Array.from(crypto.getRandomValues(new Uint8Array(6)), b=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b%32]).join('');
  await checked(ctx.client.from('ridezy_wa_sessions').upsert({user_id:ctx.user.id,phone:'91'+p.phone,code,
    received:false,expires_at:new Date(expiresAt).toISOString()}));
  return {code,support,expiresAt};
});

const path = z.string().max(150);
const submission = z.discriminatedUnion('tier',[
  z.object({tier:z.literal(2),kind:z.enum(PHOTO_IDS),document:path,selfie:path}),
  z.object({tier:z.literal(3),dl:z.string().refine(validateDL),plate:z.string().refine(validateRC).transform(normalizePlate),
    expiry:z.string().date(),licence:path,rc:path})
]);
// Staff turned these photos down, so they go. If deleting fails, the list stays and the next upload tries again.
async function discard(ctx, profileId, paths) {
  if (!paths?.length) return;
  try {
    await checked(ctx.client.storage.from('ridezy-private').remove(paths));
    await ctx.db.entities.Profile.update(profileId,{rejected_files:null});
  } catch { console.warn('Rejected photos were not deleted yet'); }
}
const files = s => s.tier===2 ? [s.document,s.selfie] : [s.licence,s.rc];
export const submitDocuments = createServerFn({method:'POST'}).middleware([requireUser]).validator(submission)
.handler(async({context:ctx,data})=>{
  const p = await mine(ctx);
  if (!basicVerified(p) || p.pending_documents || (data.tier===3 && (!personVerified(p) || data.expiry<indiaTime().date))) throw Error('Verification unavailable');
  await discard(ctx,p.id,p.rejected_files);
  const storage = ctx.client.storage.from('ridezy-private');
  if (new Set(files(data)).size!==2) throw Error('Separate uploads required');
  for (const file of files(data)) {
    if (!file.startsWith(ctx.user.id+'/verification/') || !/^[a-f0-9-]{36}\.jpg$/.test(file.slice((ctx.user.id+'/verification/').length))) throw Error('Invalid upload');
    const blob = await checked(storage.download(file));
    const bytes = new Uint8Array(await blob.slice(0,3).arrayBuffer());
    if (blob.size > 4000000 || bytes[0]!==255 || bytes[1]!==216 || bytes[2]!==255) throw Error('Invalid photo');
  }
  await ctx.scoped.entities.Profile.update(p.id,{pending_documents:{...data,gender:p.gender,submission_id:crypto.randomUUID()},submitted_at:new Date().toISOString(),
    verification_status:'pending_review',review_reason:''});
  return {ok:true};
});

// Everyone on staff checks IDs, but only after logging in with the second step.
const reviewer = ctx => ['admin','moderator','verifier'].includes(ctx.user.role);
export const idPhotos = createServerFn({method:'POST'}).middleware([requireUser]).validator(z.object({profile_id:z.string().uuid()}))
.handler(async({context:ctx,data})=>{
  if (!reviewer(ctx)) return {links:[]};
  if (!ctx.secondStep) return {links:[],secondStep:true};
  const p=await ctx.db.entities.Profile.get(data.profile_id), s=p?.pending_documents;
  if (!s) return {links:[]};
  // Written down first: no record, no photos. The page asks again every few minutes, and that's one look.
  const lately=new Date(Date.now()-1800000).toISOString(), since=p.submitted_at>lately ? p.submitted_at : lately;
  const seen=await checked(ctx.client.from('ridezy_activity').select('id').eq('actor_id',ctx.user.id).eq('subject_id',p.user_id).eq('action','Viewed {name}').gte('at',since).limit(1));
  if (!seen.length) await ctx.log('Viewed {name}',s.tier===3?'Licence and vehicle photos':'ID photos',p.user_id);
  return {links:await Promise.all(files(s).map(async file=>(await ctx.client.storage.from('ridezy-private').createSignedUrl(file,300)).data?.signedUrl))};
});

export const reviewVerification = createServerFn({method:'POST'}).middleware([requireUser])
.validator(z.object({profile_id:z.string().uuid(),submission_id:z.string().uuid().optional(),action:z.enum(['approve','reject']),reason:z.string().trim().max(400).optional(),screened:z.boolean().optional()}))
.handler(async({context:ctx,data})=>{
  if (!reviewer(ctx) || !ctx.secondStep) return {ok:false};
  const p=await ctx.db.entities.Profile.get(data.profile_id);
  const s=p?.pending_documents;
  if (!p || p.user_id===ctx.user.id || p.verification_status!=='pending_review' || s?.submission_id!==data.submission_id) return {ok:false};
  const approve=data.action==='approve';
  if (approve && (!s || !data.screened || !basicVerified(p) || s.gender!==p.gender ||
    (s.tier===3 && (!personVerified(p) || s.expiry<indiaTime().date)))) return {ok:false};
  if (!approve && !data.reason) return {ok:false};
  const fields={pending_documents:null,review_reason:approve?'':data.reason,
    verification_status:approve?(s.tier===3?'verified':'person_verified'):'rejected'};
  // Never a photo that an earlier approval still rests on.
  const kept=[p.person_documents,p.host_documents].filter(Boolean).flatMap(files);
  const rejected=!approve && s ? files(s).filter(f=>!kept.includes(f)) : [];
  if (rejected.length) fields.rejected_files=rejected;
  if(approve && s.tier===2) Object.assign(fields,{person_verified:true,gender_verified:!!p.gender,person_documents:s});
  if(approve && s.tier===3) Object.assign(fields,{licence_verified:true,rc_verified:true,approved_dl:s.dl,
    approved_plate:s.plate,approved_expiry:s.expiry,host_documents:s,vehicle_rc_number:s.plate,driving_licence_number:s.dl,driving_licence_expiry:s.expiry});
  const updated=await checked(ctx.client.from('profiles').update({fields}).eq('id',p.id).eq('updated_date',p.updated_date).select('id').maybeSingle());
  if (!updated) return {ok:false};
  await discard(ctx,p.id,rejected);
  if (approve && s.tier===3) await ctx.db.entities.Ride.updateMany({created_by_id:p.user_id},{$set:{driver_verified:true}});
  await notify(ctx.db,{userId:p.user_id,title:approve?'Verification approved':'Re-upload requested',body:approve?s.tier===3?'You can offer rides now.':'Your photo ID is approved.':data.reason});
  await ctx.log(approve?'Approved {name}':'Asked {name} for new photos',(s?.tier===3?'Licence and vehicle':'Photo ID')+(approve?'':': '+data.reason),p.user_id);
  return {ok:true};
});
