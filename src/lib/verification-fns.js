import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from './auth-middleware';
import { checked } from './supabase';
import { basicVerified, personVerified, PHOTO_IDS, validMobile } from './trust';
import { normalizePlate,validateRC,validateDL } from './indian-docs';
import { indiaTime } from './departure';
import { notify } from './ride-events.server';

const mine = async ctx => (await ctx.scoped.entities.Profile.filter({user_id:ctx.user.id}))[0];
export const whatsappCheck = createServerFn({method:'POST'}).middleware([requireUser])
.validator(z.object({resume:z.boolean().optional(),code:z.string().regex(/^RIDEZY-[A-Z0-9]{6}$/).optional()}))
.handler(async({context:ctx,data})=>{
  const p = await mine(ctx);
  if (!p || !validMobile(p.phone) || !ctx.user.email) return {error:'Save your profile with a valid Indian number first.'};
  if (data.code) return {verified: await checked(ctx.client.rpc('ridezy_confirm_phone',{uid:ctx.user.id,challenge:data.code}))};
  const support = process.env.RIDEZY_SUPPORT_WHATSAPP?.replace(/\D/g,'');
  if (!/^\d{10,15}$/.test(support || '') || !process.env.WHATSAPP_APP_SECRET || !process.env.WHATSAPP_PHONE_NUMBER_ID ||
      !process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) return {error:'WhatsApp verification is not configured yet.'};
  if(data.resume){
    const active=await checked(ctx.client.from('ridezy_wa_sessions').select('code,expires_at,received')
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
const files = s => s.tier===2 ? [s.document,s.selfie] : [s.licence,s.rc];
export const submitDocuments = createServerFn({method:'POST'}).middleware([requireUser]).validator(submission)
.handler(async({context:ctx,data})=>{
  const p = await mine(ctx);
  if (!basicVerified(p) || p.pending_documents || (data.tier===3 && (!personVerified(p) || data.expiry<indiaTime().date))) throw Error('Verification unavailable');
  const storage = ctx.client.storage.from('ridezy-private');
  if (new Set(files(data)).size!==2) throw Error('Separate uploads required');
  for (const file of files(data)) {
    if (!file.startsWith(ctx.user.id+'/verification/') || !/^[a-f0-9-]{36}\.jpg$/.test(file.slice((ctx.user.id+'/verification/').length))) throw Error('Invalid upload');
    const blob = await checked(storage.download(file));
    const bytes = new Uint8Array(await blob.slice(0,3).arrayBuffer());
    if (blob.size > 4000000 || bytes[0]!==255 || bytes[1]!==216 || bytes[2]!==255) throw Error('Invalid photo');
  }
  await ctx.scoped.entities.Profile.update(p.id,{pending_documents:{...data,gender:p.gender,submission_id:crypto.randomUUID()},
    verification_status:'pending_review',review_reason:''});
  return {ok:true};
});

export const listPendingVerifications = createServerFn({method:'POST'}).middleware([requireUser]).validator(z.object({}))
.handler(async({context:ctx})=>{
  if (!['admin','verifier'].includes(ctx.user.role)) return {items:[]};
  const rows = await ctx.db.entities.Profile.filter({verification_status:'pending_review'},{limit:50});
  const items = await Promise.all(rows.map(async p=>{
    const s=p.pending_documents;
    const links=s?await Promise.all(files(s).map(async file=>{
      const link = await ctx.client.storage.from('ridezy-private').createSignedUrl(file,300);
      return link.data?.signedUrl;
    })):[];
    return {id:p.id,name:p.name,gender:p.gender,email:p.email,submission:s,links};
  }));
  return {items};
});

export const reviewVerification = createServerFn({method:'POST'}).middleware([requireUser])
.validator(z.object({profile_id:z.string().uuid(),submission_id:z.string().uuid().optional(),action:z.enum(['approve','reject']),reason:z.string().trim().max(400).optional(),screened:z.boolean().optional()}))
.handler(async({context:ctx,data})=>{
  if (!['admin','verifier'].includes(ctx.user.role)) return {ok:false};
  const p=await ctx.db.entities.Profile.get(data.profile_id);
  const s=p?.pending_documents;
  if (!p || p.user_id===ctx.user.id || p.verification_status!=='pending_review' || s?.submission_id!==data.submission_id) return {ok:false};
  const approve=data.action==='approve';
  if (approve && (!s || !data.screened || !basicVerified(p) || s.gender!==p.gender ||
    (s.tier===3 && (!personVerified(p) || s.expiry<indiaTime().date)))) return {ok:false};
  if (!approve && !data.reason) return {ok:false};
  const fields={pending_documents:null,review_reason:approve?'':data.reason,
    verification_status:approve?(s.tier===3?'verified':'person_verified'):'rejected'};
  if(approve && s.tier===2) Object.assign(fields,{person_verified:true,gender_verified:!!p.gender,person_documents:s});
  if(approve && s.tier===3) Object.assign(fields,{licence_verified:true,rc_verified:true,approved_dl:s.dl,
    approved_plate:s.plate,approved_expiry:s.expiry,host_documents:s,vehicle_rc_number:s.plate,driving_licence_number:s.dl,driving_licence_expiry:s.expiry});
  const updated=await checked(ctx.client.from('profiles').update({fields}).eq('id',p.id).eq('updated_date',p.updated_date).select('id').maybeSingle());
  if (!updated) return {ok:false};
  if (approve && s.tier===3) await ctx.db.entities.Ride.updateMany({created_by_id:p.user_id},{$set:{driver_verified:true}});
  await notify(ctx.db,{userId:p.user_id,title:approve?'Verification approved':'Re-upload requested',body:approve?'Tier '+s.tier+' approved.':data.reason});
  return {ok:true};
});
