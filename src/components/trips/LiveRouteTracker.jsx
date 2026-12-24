import {useEffect,useState,lazy,Suspense} from 'react';
import {createPortal} from 'react-dom';
import {useServerFn} from '@tanstack/react-start';
import {toast} from 'sonner';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {pickupAction} from '@/lib/trip-actions';
import {postAlert} from '@/lib/ride-alerts';

const MapView=lazy(()=>import('./RouteMapView'));
const active=b=>b.status==='accepted' && b.heading && b.ride_status==='scheduled';

function Stream({id}){
  const send=useServerFn(pickupAction);
  useEffect(()=>{
    const gps=navigator.geolocation;
    if(!gps){toast.error('Location sharing is unavailable.');return;}
    let latest,closed=false,sending=false,last=0;
    function ping(){
      if(!latest || sending || closed || Date.now()-latest.timestamp>30000 || latest.timestamp===last)return;
      const {coords,timestamp}=latest;
      sending=true;
      send({data:{id,action:'ping',lat:coords.latitude,lng:coords.longitude,timestamp}})
        .then(()=>{last=timestamp;}).catch(()=>{}).finally(()=>{sending=false;});
    }
    const receive=p=>{latest=p;if(!last)ping();};
    const watch=gps.watchPosition(receive,()=>toast.error('Enable GPS to share pickup progress.',{id:'gps'}),{enableHighAccuracy:true,maximumAge:0});
    const timer=setInterval(()=>{
      if(latest && latest.timestamp!==last)ping();
      else gps.getCurrentPosition(p=>{latest=p;ping();},()=>{},{maximumAge:0,timeout:5500,enableHighAccuracy:true});
    },6000);
    return ()=>{closed=true;clearInterval(timer);gps.clearWatch(watch);};
  },[id,send]);
  return null;
}

function Estimate({b,open}){
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const tick=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(tick);},[]);
  const stale=now-Date.parse(b.host_live_at)>30000;
  const mins=b.eta_minutes;
  useEffect(()=>{
    if(Number.isInteger(mins) && !stale) postAlert({kind:'eta',rideId:b.ride_id,booking:b.id,minutes:mins});
  },[b.id,b.ride_id,mins,stale]);
  useEffect(()=>()=>{postAlert({kind:'eta',rideId:b.ride_id,close:true});},[b.ride_id]);
  return <button type="button" onClick={open} className="fixed top-[calc(3.5rem+env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-40 rounded-full bg-gray-900/95 text-white px-3.5 py-1.5 text-xs font-semibold shadow-lg select-none cursor-pointer whitespace-nowrap">
    {Number.isInteger(mins)?(stale?'Last seen ~':'Ridezy \u00b7 ~')+mins+' mins away':'Ridezy \u00b7 Waiting for GPS'}
  </button>;
}

export default function LiveRouteTracker({offered,booked,focus}){
  const [map,setMap]=useState(null);
  useEffect(()=>{
    const show=e=>setMap(e.detail);
    window.addEventListener('pickup-map',show);
    return ()=>window.removeEventListener('pickup-map',show);
  },[]);
  useEffect(()=>{if(focus?.panel==='heading')setMap(focus.booking);},[focus]);
  const rides=booked.filter(active);
  const selected=rides.find(b=>b.id===map);
  const first=selected||rides[0];
  return <>
    {offered.flatMap(r=>r.requests.filter(active).map(b=><Stream key={b.id} id={b.id}/>))}
    {first && createPortal(<Estimate key={first.id} b={first} open={()=>setMap(first.id)}/>,document.body)}
    {selected && <Dialog open onOpenChange={()=>setMap(null)}><DialogContent className="w-[94vw] rounded-2xl">
      <DialogTitle>Live Pickup Tracker</DialogTitle>
      <DialogDescription>{selected.pickup_junction || selected.from_location}</DialogDescription>
      <Suspense fallback="Loading map..."><MapView start={{lat:selected.start_lat,lng:selected.start_lng}}
        end={{lat:selected.end_lat,lng:selected.end_lng}} hostLive={selected.host_lat!=null?{lat:selected.host_lat,lng:selected.host_lng}:null}/></Suspense>
    </DialogContent></Dialog>}
  </>;
}