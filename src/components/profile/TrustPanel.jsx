import {useEffect,useState,useRef} from 'react';
import {useServerFn} from '@tanstack/react-start';
import {useQueryClient} from '@tanstack/react-query';
import {toast} from 'sonner';
import {supabase,checked} from '@/lib/supabase';
import {whatsappCheck,submitDocuments} from '@/lib/verification-fns';
import {basicVerified,personVerified,eligibleHost,PHOTO_IDS,prohibitedDocument,mobileDigits} from '@/lib/trust';
import {validateDL,validateRC} from '@/lib/indian-docs';
import {indiaTime} from '@/lib/departure';

const btn='rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50';
const field='block w-full rounded-xl border bg-white px-3 py-3 text-base';

async function UploadPrivateFile(file) {
  if (!file || prohibitedDocument(file.name || '') || !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>10000000)
    throw Error('Use a JPG, PNG or WebP photo under 10 MB. Aadhaar is prohibited.');
  const bitmap=await createImageBitmap(file);
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
  canvas.width=bitmap.width*scale; canvas.height=bitmap.height*scale;
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  const photo=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.88));
  const {user}=await checked(supabase().auth.getUser());
  const path=user.id+'/verification/'+crypto.randomUUID()+'.jpg';
  await checked(supabase().storage.from('ridezy-private').upload(path,photo));
  return path;
}

function Selfie({capture,done}) {
  const video=useRef(null);
  const [active,setActive]=useState(false);
  function stop(){
    video.current?.srcObject?.getTracks().forEach(track=>track.stop());
    setActive(false);
  }
  useEffect(()=>{
    const el=video.current;
    return ()=>el?.srcObject?.getTracks().forEach(t=>t.stop());
  },[]);
  async function start(){
    try {
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false});
      if (!video.current) return stream.getTracks().forEach(t=>t.stop());
      video.current.srcObject=stream;setActive(true);
    } catch {toast.error('Allow camera access to take a live selfie.');}
  }
  function snap(){
    const el=video.current;
    if (!el.videoWidth) return;
    const canvas=document.createElement('canvas');
    canvas.width=el.videoWidth;canvas.height=el.videoHeight;
    canvas.getContext('2d').drawImage(el,0,0);
    canvas.toBlob(capture,'image/jpeg',0.9); stop();
  }
  return <div><video ref={video} hidden={!active} muted playsInline autoPlay className="max-h-64 rounded-xl"/>
    <button type="button" className={btn} onClick={active?snap:start}>{active?'Capture selfie':done?'Retake selfie':'Take live selfie'}</button>
    {active && <button type="button" className="p-3" onClick={stop}>Cancel</button>}</div>;
}

export default function TrustPanel({profile:p,phone}) {
  const check=useServerFn(whatsappCheck), submit=useServerFn(submitDocuments);
  const cache=useQueryClient();
  const [session,setSession]=useState(null);
  const [busy,setBusy]=useState(false);
  const [docs,setDocs]=useState({kind:PHOTO_IDS[0]});
  const [consent,setConsent]=useState(false);
  const change=(key,value)=>setDocs(d=>({...d,[key]:value}));
  const refresh=()=>cache.invalidateQueries({queryKey:['profile']});
  const [expiresIn,setExpiresIn]=useState(null);
  const [unavailable,setUnavailable]=useState('');
  const requestId=useRef(0);
  const saved=p?.phone;
  const userId=p?.user_id;
  useEffect(()=>{
    setSession(null);
    setUnavailable('');
    if(!saved || p.mobile_verified)return;
    let mounted=true;
    function resume(){
      const id=++requestId.current;
      check({data:{resume:true}}).then(res=>{
        if(!mounted || id!==requestId.current)return;
        setUnavailable(res.error || '');
        setSession(res.code ? res : null);
      }).catch(()=>{ /* Manual verification remains available on transient failure. */ });
    }
    resume();
    window.addEventListener('focus',resume);
    return ()=>{mounted=false;window.removeEventListener('focus',resume);};
  },[saved,userId,p?.mobile_verified,check]);
  useEffect(()=>{
    if(!session){setExpiresIn(null);return;}
    const tick=()=>setExpiresIn(Math.max(0,Math.ceil((session.expiresAt-Date.now())/1000)));
    tick();
    const timer=setInterval(tick,1000);
    return ()=>clearInterval(timer);
  },[session]);
  async function verify(code){
    ++requestId.current;
    setBusy(true);
    try {
      const res=await check({data:code?{code}:{}});
      if(res.error) return toast.error(res.error);
      if(!code) setSession(res);
      else if(res.verified){setSession(null);await refresh();toast.success('Mobile verified');}
      else toast.error('No matching message yet. Send from the saved number within 10 minutes.');
    } catch {toast.error('Verification unavailable. Save your profile and retry.');}
    finally {setBusy(false);}
  }
  const basic=basicVerified(p), person=personVerified(p), host=eligibleHost(p,p?.approved_plate);
  const tier=person?3:2;
  const upload=(key,label)=><label className="block">{label}
    <input className="mt-1 block w-full text-xs" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
      const file=e.target.files[0];
      if(file && prohibitedDocument(file.name)){e.target.value='';change(key,null);toast.error('Aadhaar is not accepted.');return;}
      change(key,file);
    }}/></label>;
  async function send(){
    setBusy(true);
    try {
      if(!consent) return;
      if(person && (!validateDL(docs.dl) || !validateRC(docs.plate || '') || !docs.expiry || docs.expiry<indiaTime().date))
        return toast.error('Check your DL, expiry date and vehicle registration.');
      const keys=person?['licence','rc']:['document','selfie'];
      if(keys.some(key=>!docs[key])) return toast.error('Both photos are required.');
      const data={tier,kind:docs.kind,dl:docs.dl,plate:docs.plate,expiry:docs.expiry};
      for(const key of keys) data[key]=await UploadPrivateFile(docs[key]);
      await submit({data}); setDocs({kind:PHOTO_IDS[0]});setConsent(false);await refresh();
      toast.success('Submitted for private review.');
    }catch{toast.error('Upload failed. Use separate, valid photos under 10 MB each.');}
    finally{setBusy(false);}
  }
  return <section className="space-y-4 rounded-2xl border bg-white p-5 text-sm">
    <h2 className="text-lg font-semibold">Verification</h2>
    <h3 className="font-semibold">Tier 1 · Email and +91 mobile {basic && '✓'}</h3>
    {!p || mobileDigits(phone)!==p.phone ? <p>Save your profile before verifying this number.</p> : !basic && <>
      {unavailable ? <p role="status" className="rounded-xl bg-amber-50 p-3 text-amber-900">{unavailable}</p> : !session || expiresIn===0 ? <button type="button" className={btn} disabled={busy} onClick={()=>verify()}>{expiresIn===0?'Code expired. Generate a new code':'Generate WhatsApp code'}</button> :
        <div className="grid gap-3"><div className="rounded-xl bg-emerald-50 p-4 text-emerald-900">
            <strong className="text-lg tracking-wide">{session.code}</strong>
            {expiresIn>0 && <span className="ml-3 tabular-nums">{Math.floor(expiresIn/60)}:{String(expiresIn%60).padStart(2,'0')} left</span>}
            <p className="mt-1">{session.received?'Message received. Confirm below.':'Send the prefilled message from your saved WhatsApp number ending in '+saved.slice(-4)+', then return here. Only send a code you generated yourself.'}</p>
          </div>
          <a className={btn} target="_blank" rel="noopener noreferrer" href={'https://wa.me/'+session.support+'?text='+encodeURIComponent('Verify my Ridezy +91 number: '+session.code)}>Verify via WhatsApp</a>
          <button className={btn} type="button" disabled={busy} onClick={()=>verify(session.code)}>I've Sent the WhatsApp Code · Confirm</button>
          <button type="button" disabled={busy} onClick={()=>verify()}>Generate new code</button></div>}
    </>}
    <h3 className="font-semibold">Tier 2 · Photo ID and live selfie {person && '✓'}</h3>
    <p>Required for Women-Only rides and intercity passengers.</p>
    <h3 className="font-semibold">Tier 3 · Host licence and vehicle RC {host && '✓'}</h3>
    {p?.review_reason && <p role="alert" className="text-rose-700">Re-upload requested · {p.review_reason}</p>}
    {p?.pending_documents ? <p>Tier {p.pending_documents.tier} is in review.</p> : basic && !host &&
      <div className="grid gap-3">
        <strong>Tier {tier} · Private review</strong>
        <p>Never upload Aadhaar. Use only the listed documents.</p>
        {!person ? <>
          <select aria-label="Photo ID type" className={field} value={docs.kind} onChange={e=>change('kind',e.target.value)}>{PHOTO_IDS.map(k=><option key={k}>{k}</option>)}</select>
          {upload('document','Photo of your ID')}
          <Selfie capture={file=>change('selfie',file)} done={!!docs.selfie}/>
        </> : <>
          <input className={field} placeholder="Driving licence number" aria-label="Driving licence number" onChange={e=>change('dl',e.target.value)}/>
          <label>Licence expiry<input type="date" className={field} min={indiaTime().date} onChange={e=>change('expiry',e.target.value)}/></label>
          {upload('licence','Driving licence photo')}
          <input className={field} placeholder="Vehicle registration" aria-label="Vehicle registration" onChange={e=>change('plate',e.target.value)}/>
          {upload('rc','Registration certificate photo')}
        </>}
        <label><input type="checkbox" className="accent-emerald-700" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I confirm these are my documents and do not contain Aadhaar.</label>
        <button type="button" className={btn} disabled={!consent || busy} onClick={send}>{busy?'Submitting…':'Submit for review'}</button>
      </div>}
  </section>;
}
