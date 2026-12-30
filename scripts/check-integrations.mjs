// Run node --env-file=.env.local scripts/check-integrations.mjs from the app directory.
// Only report variable names. Never log secret values or webhook URLs with tokens.
const env=process.env;
const groups={
  'Twilio SMS verification':['TWILIO_ACCOUNT_SID','TWILIO_AUTH_TOKEN','TWILIO_VERIFY_SERVICE_SID'],
  'WhatsApp verification':['RIDEZY_SUPPORT_WHATSAPP','WHATSAPP_PHONE_NUMBER_ID','WHATSAPP_APP_SECRET','WHATSAPP_WEBHOOK_VERIFY_TOKEN'],
  'WhatsApp alerts':['WHATSAPP_PHONE_NUMBER_ID','WHATSAPP_ACCESS_TOKEN'],
  'Email alerts':['RESEND_API_KEY','RIDEZY_EMAIL_FROM'],
  'Masked calling':['EXOTEL_SID','EXOTEL_API_KEY','EXOTEL_TOKEN','RIDEZY_MASKED_NUMBER'],
  'Dedicated walking router':['RIDEZY_FOOT_OSRM_URL']
};
for(const [name,keys] of Object.entries(groups)){
  const missing=keys.filter(k=>!env[k]?.trim());
  console.log(name,missing.length?'missing '+missing.join(', '):'settings present, provider untested');
  if(missing.length)process.exitCode=1;
}
if(env.RIDEZY_SUPPORT_WHATSAPP && !/^[1-9]\d{9,14}$/.test(env.RIDEZY_SUPPORT_WHATSAPP.replace(/[ +()-]/g,''))){
  console.error('Support number must include country code');process.exitCode=1;
}
if(env.WHATSAPP_PHONE_NUMBER_ID && !/^\d+$/.test(env.WHATSAPP_PHONE_NUMBER_ID)){
  console.error('Invalid Meta phone number ID');process.exitCode=1;
}
if(process.argv.includes('--local') && env.WHATSAPP_WEBHOOK_VERIFY_TOKEN){
  const url='http://localhost:3000/api/whatsapp-verify-webhook';
  const challenge=String(Date.now());
  const check=token=>fetch(url+'?'+new URLSearchParams({'hub.mode':'subscribe','hub.challenge':challenge,'hub.verify_token':token}),
    {redirect:'error',signal:AbortSignal.timeout(10000)});
  try {
    const invalid=await check('invalid-'+challenge);
    const valid=await check(env.WHATSAPP_WEBHOOK_VERIFY_TOKEN);
    const unsigned=await fetch(url,{method:'POST',body:'{}',redirect:'error',signal:AbortSignal.timeout(10000)});
    if(invalid.status!==403 || valid.status!==200 || await valid.text()!==challenge || unsigned.status!==403)throw Error();
    console.log('Local webhook challenge and unsigned event checks passed');
  }catch{
    console.error('Webhook check failed. Check Ridezy is running on localhost:3000 with the same local configuration.');
    process.exitCode=1;
  }
}
