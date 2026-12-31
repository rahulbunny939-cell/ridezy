import { haversineKm, CITY_LIMIT, WALK_LIMIT as LIMIT } from './city-limit.js';
import { segmentQuote } from './ride-segments.js';
import { canDepart } from './departure.js';

const distance = (a,b) => haversineKm(a,b)*1000;


// Stable route offsets keep every existing booking index valid for the life of a ride.
export function commuteStops(route,from,to) {
  const length=Math.round(route.metres);
  if (!(length>0 && length<=CITY_LIMIT*1000)) return null;
  const path=route.geometry.map(([lng,lat])=>({lat,lng}));
  const cumulative=[0];
  for(let i=1;i<path.length;i++) cumulative.push(cumulative[i-1]+distance(path[i-1],path[i]));
  const total=cumulative.at(-1);
  if(!(total>0))return null;
  const count=Math.ceil(length/50);
  let j=1,section=0,end=route.sections?.[0]?.distance || 0;
  return Array.from({length:count+1},(_,i)=>{
    const target=total*i/count;
    while(j<path.length-1 && cumulative[j]<target)j++;
    const t=(target-cumulative[j-1])/(cumulative[j]-cumulative[j-1]||1);
    const coord=k=>Number((path[j-1][k]+t*(path[j][k]-path[j-1][k])).toFixed(6));
    const metres=Math.round(length*i/count);
    while(section+1<route.sections?.length && end<metres)end+=route.sections[++section].distance;
    const street=route.sections?.[section]?.name;
    const offset=(metres/1000).toFixed(2)+' km';
    const label=i===0?from:i===count?to:street?street.slice(0,65)+' ('+offset+')':offset+' along route';
    return {metres,label,lat:coord('lat'),lng:coord('lng')};
  });
}

function nearby(stops,point) {
  const ranked=stops.map((p,i)=>({p,i,d:distance(point,p)})).filter(x=>x.d<=LIMIT).sort((a,b)=>a.d-b.d);
  const choices=[];
  for(const x of ranked){
    if(choices.every(y=>Math.abs(y.p.metres-x.p.metres)>=90))choices.push(x);
    if(choices.length===3)break;
  }
  return choices;
}

let nextRequest=0;
async function footMatrix(points) {
  const custom=process.env.RIDEZY_FOOT_OSRM_URL;
  if(!custom){
    const start=Math.max(Date.now(),nextRequest);
    if(start-Date.now()>3500)throw Error('Walking service busy');
    nextRequest=start+1100;
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,start-Date.now())));
  }
  const base=custom || 'https://routing.openstreetmap.de/routed-foot';
  const coords=points.map(p=>p.lng.toFixed(6)+','+p.lat.toFixed(6)).join(';');
  const res=await fetch(base+'/table/v1/foot/'+coords+'?annotations=distance',{
    signal:AbortSignal.timeout(7000),headers:{'User-Agent':'Ridezy/1.0 (hello@ridezy.app)'}
  });
  if(!res.ok)throw Error('Walking service unavailable');
  const data=await res.json();
  if(data.code!=='Ok' || !data.distances)throw Error('No walking distances');
  return (a,b)=>{
    const d=data.distances[a]?.[b],inGap=data.sources[a]?.distance,outGap=data.destinations[b]?.distance;
    if(![d,inGap,outGap].every(n=>Number.isFinite(n)&&n>=0) || inGap>35 || outGap>35)return Infinity;
    return Math.ceil(Math.max(distance(points[a],points[b]),d+inGap+outGap));
  };
}

export async function matchCommutes(rides,origin,destination,router=footMatrix) {
  if(!origin || !destination)return [];
  const candidates=[];
  for(const ride of rides){
    if(!ride.auto_commute || ride.trip_type!=='commute' || ride.status!=='active' || ride.paused ||
       !canDepart(ride.date,ride.departure_time))continue;
    const starts=nearby(ride.route_stops,origin),ends=nearby(ride.route_stops,destination);
    const pairs=[];
    for(const a of starts)for(const b of ends){
      const quote=segmentQuote(ride,a.i,b.i);
      if(!quote?.seats || !quote.price || quote.metres<Math.min(1500,ride.route_stops.at(-1).metres))continue;
      pairs.push({a,b,quote});
    }
    if(pairs.length)candidates.push({ride,pairs,score:Math.min(...pairs.map(x=>x.a.d+x.b.d))});
  }
  const results=[];
  candidates.sort((a,b)=>a.score-b.score);
  // Batch walking checks for multiple hosts in one pedestrian routing request.
  for(let offset=0;offset<Math.min(candidates.length,36) && results.length<20;offset+=12){
    const group=candidates.slice(offset,offset+12);
    const points=[origin,destination,...new Set(group.flatMap(c=>c.pairs.flatMap(({a,b})=>[a.p,b.p])))];
    const walk=await router(points);
    for(const {ride,pairs} of group){
      let best;
      for(const {a,b,quote} of pairs){
        const walkIn=walk(0,points.indexOf(a.p)),walkOut=walk(points.indexOf(b.p),1);
        if(!(walkIn<=LIMIT && walkOut<=LIMIT) || (best && best.walkIn+best.walkOut<=walkIn+walkOut))continue;
        best={...quote,start:a.i,end:b.i,walkIn,walkOut,origin,destination,pick:a.p,exit:b.p};
      }
      if(best)results.push({...ride,match:best});
    }
  }
  return results.sort((a,b)=>a.match.walkIn+a.match.walkOut-b.match.walkIn-b.match.walkOut).slice(0,20);
}

export function publicRoute(ride){
  if(!ride.auto_commute)return ride;
  const {route_stops,leg_used,commute_path,...summary}=ride;
  return summary;
}
