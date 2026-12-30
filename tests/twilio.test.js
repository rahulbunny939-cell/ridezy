import test from 'node:test';
import assert from 'node:assert/strict';
import {verifySms} from '../src/lib/twilio.server.js';

const env={TWILIO_ACCOUNT_SID:'AC'+'1'.repeat(32),TWILIO_VERIFY_SERVICE_SID:'VA'+'2'.repeat(32),TWILIO_AUTH_TOKEN:'test'};
const sid='VE'+'3'.repeat(32);
const phone='9876543210';
function fixture() {
  const client={
    from(){return this;}, select(){return this;}, eq(){return this;}, like(){return this;}, gt(){return this;},
    maybeSingle(){return {data:this.row};},
    upsert(row){this.row=row;return {};},
    update(){this.received=true;return this;},
    rpc(name){if(name==='ridezy_confirm_phone') this.confirmed=true;return {data:true};}
  };
  const run=(code,status,extra={})=>verifySms(client,'user',phone,code,env,async(url,{body})=>{
    assert.equal(body.get(code?'VerificationSid':'To'),code?sid:'+91'+phone);
    return {ok:true,json:async()=>({sid,status,service_sid:env.TWILIO_VERIFY_SERVICE_SID,to:'+91'+phone,...extra})};
  });
  return {client,run};
}
test('SMS requires an active challenge and matching Twilio approval',async()=>{
  const {client,run}=fixture();
  assert.ok((await run('123456','approved')).error);
  assert.deepEqual(await run(undefined,'pending'),{sent:true});
  assert.equal(client.row.code,sid);
  assert.ok((await run('123456','pending')).error);
  assert.ok((await run('123456','approved',{to:'+919000000000'})).error);
  assert.ok((await run('123456','approved',{sid:'VE'+'4'.repeat(32)})).error);
  assert.equal(client.received,undefined);
  assert.deepEqual(await run('123456','approved'),{verified:true});
  assert.equal(client.confirmed,true);
});
test('SMS stops before dispatch when the rate limit is reached',async()=>{
  const {client,run}=fixture();
  client.rpc=()=>({data:false});
  assert.ok((await run(undefined,'pending')).error);
  assert.equal(client.row,undefined);
});
