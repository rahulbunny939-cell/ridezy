import {useEffect,useState} from 'react';
import {useServerFn} from '@tanstack/react-start';
import {toast} from 'sonner';
import {pickupAction} from '@/lib/trip-actions';
import {postAlert} from '@/lib/ride-alerts';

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

function ArrivalAlert({b}){
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const tick=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(tick);},[]);
  const stale=now-Date.parse(b.host_live_at)>30000;
  const mins=b.eta_minutes;
  useEffect(()=>{
    if(Number.isInteger(mins) && !stale) postAlert({kind:'eta',rideId:b.ride_id,booking:b.id,minutes:mins});
  },[b.id,b.ride_id,mins,stale]);
  useEffect(()=>()=>{postAlert({kind:'eta',rideId:b.ride_id,close:true});},[b.ride_id]);
  return null;
}

// Shows nothing: a host's phone sends its position on the way to pickup, and a rider gets arrival alerts.
export default function LiveRouteTracker({offered,booked}){
  return <>
    {offered.flatMap(r=>r.requests.filter(active).map(b=><Stream key={b.id} id={b.id}/>))}
    {booked.filter(active).slice(0,1).map(b=><ArrivalAlert key={b.id} b={b}/>)}
  </>;
}
