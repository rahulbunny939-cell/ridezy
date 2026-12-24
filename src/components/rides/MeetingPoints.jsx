import {MapPin,Footprints} from 'lucide-react';

export default function MeetingPoints({meeting}) {
  if(!meeting)return null;
  return <div className="my-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-3 text-xs text-emerald-900">
    <div className="flex items-center gap-2 font-semibold"><Footprints size={16}/> Walk {meeting.walkIn} m · Ride · Walk {meeting.walkOut} m</div>
    <div className="mt-2 grid grid-cols-2 gap-2">
      {[[meeting.pick,'Pickup'],[meeting.exit,'Drop-off']].map(([p,label])=>
        <a key={label} className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-white font-semibold text-emerald-800 ring-1 ring-emerald-100"
          href={'https://www.openstreetmap.org/?mlat='+p.lat+'&mlon='+p.lng+'#map=18/'+p.lat+'/'+p.lng}
          target="_blank" rel="noopener noreferrer"><MapPin size={14}/>{label} map ↗</a>)}
    </div>
    <p className="mt-2 leading-4">Check both pins. Only agree to safe, accessible places where stopping is allowed.</p>
    <a className="mt-1 inline-block text-[10px] underline" href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors · Fix the map</a>
  </div>;
}
