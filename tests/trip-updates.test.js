import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {notify} from '../src/lib/ride-events.server.js';
import {basicVerified,prohibitedDocument} from '../src/lib/trust.js';
import {inboundCodes} from '../src/lib/whatsapp.server.js';

test('only signed messages to the configured WhatsApp account count',()=>{
  const env={WHATSAPP_APP_SECRET:'test',WHATSAPP_PHONE_NUMBER_ID:'42'};
  const raw=JSON.stringify({entry:[{changes:[{value:{metadata:{phone_number_id:'42'},
    messages:['919000000000','12000000000'].map(from=>({from,text:{body:'Verify my Ridezy +91 number: RIDEZY-ABC234'}}))}}]}]});
  const sig='sha256='+createHmac('sha256','test').update(raw).digest('hex');
  assert.deepEqual(inboundCodes(raw,sig,env),[{phone:'919000000000',code:'RIDEZY-ABC234'}]);
  assert.equal(inboundCodes(raw+' ',sig,env),null);
  assert.deepEqual(inboundCodes(raw,sig,{...env,WHATSAPP_PHONE_NUMBER_ID:'43'}),[]);
  assert.ok(prohibitedDocument('Aadhaar.jpg'));
  assert.ok(basicVerified({phone:'9000000000',mobile_verified:true,email:'user@gmail.com'}));
});

test('channel allowlists and opt outs',async t=>{
  const original=process.env;
  process.env={...original,WHATSAPP_ACCESS_TOKEN:'fake',WHATSAPP_PHONE_NUMBER_ID:'42'};
  t.after(()=>{process.env=original});
  const wa=[],bell=[],mail=[];
  t.mock.method(globalThis,'fetch',async (_,options)=>{wa.push(JSON.parse(options.body).template.name);return {ok:true}});
  const profile={phone:'9000000000',mobile_verified:true};
  const db={entities:{Notification:{create:n=>bell.push(n)},Profile:{filter:()=>[profile]},User:{get:()=>({email:'a@example.org'})}},
    integrations:{Core:{SendEmail:m=>mail.push(m.subject)}}};
  const events=['request','accepted','time','cancelled','completed','chat','heading','eta','app','dispute','board','absent'];
  for(const event of events)await notify(db,{userId:'1',title:event,event});
  profile.email_alerts=profile.whatsapp_alerts=false;
  await notify(db,{userId:'1',event:'accepted'});
  await notify(db,{userId:'1',event:'cancelled'});
  assert.equal(bell.length,events.length+2);
  assert.deepEqual(mail,events.slice(0,5));
  assert.deepEqual(wa,['ridezy_ride_request','ridezy_ride_accepted','ridezy_ride_cancelled']);
});

test('worker deduplicates ETA, clears on boarding and separates normal alerts',async()=>{
  const handlers={},shown=[];
  let current;
  const self={addEventListener:(name,cb)=>handlers[name]=cb,registration:{
    getNotifications:({tag})=>current?.tag===tag?[current]:[],
    showNotification:(title,opts)=>{shown.push(opts);current={...opts,close:()=>{current=null}}}
  }};
  vm.runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),{self:{navigator:{userAgent:'Chrome'},...self}});
  // Capture the worker lifetime promise.
  async function run(data){let work;handlers.message({data:{kind:'eta',rideId:'a',...data},waitUntil:p=>{work=p}});await work}
  for(const minutes of [6,6,5])await run({minutes});
  assert.equal(shown.length,2);
  assert.equal(current.tag,'ridezy-eta-a');
  assert.ok(current.silent && !current.renotify);
  await run({close:true});
  assert.equal(current,null);
  await run({kind:'alert',title:'Accepted',tag:''});
  assert.ok(current.renotify && !current.silent);
  assert.match(current.tag,/^ridezy-app-/);
});

import {paymentWindowOpen} from '../src/lib/settlement.js';
test('only undisputed payments can change in the first 24 hours',()=>{
  const b={ride_status:'completed',completed_at:new Date(0).toISOString(),payment_status:'reported_paid'};
  assert.equal(paymentWindowOpen(b,86399999),true);
  assert.equal(paymentWindowOpen(b,86400000),false);
  assert.equal(paymentWindowOpen({...b,payment_status:'disputed'},1),false);
  assert.equal(paymentWindowOpen({...b,payment_status:'paid'},1),false);
});
