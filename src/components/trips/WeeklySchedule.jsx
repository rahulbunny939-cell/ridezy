import {useState} from 'react';
import {useMutation,useQueryClient} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {CalendarDays} from 'lucide-react';
import {toast} from 'sonner';
import {manageWeeklyPlan} from '@/lib/server-fns';
import {commuteWeek,mondayOf,weekday,WEEKDAYS} from '@/lib/commute-week';
import {indiaTime,canDepart} from '@/lib/departure';

const button='min-h-10 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-800 disabled:opacity-50';
const active='min-h-10 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50';
const label=d=>new Date(d+'T00:00Z').toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});

function Editor({plan,week,save,busy,close}){
  const [scope,setScope]=useState('week');
  const weekly=plan.override_week===week ? plan.override_times : plan.timetable;
  const [draft,setDraft]=useState({week:weekly,future:plan.timetable});
  const times=draft[scope];
  const set=(day,time)=>{
    const next={...times};
    if(time===null)delete next[day];else next[day]=time;
    setDraft({...draft,[scope]:next});
  };
  return <div className="mt-3 space-y-3">
    <div className="grid grid-cols-2 gap-2">
      {['week','future'].map(s=><button key={s} type="button" aria-pressed={s===scope} className={s===scope?active:button}
        onClick={()=>setScope(s)}>{s==='week'?'This week only':'This & future weeks'}</button>)}
    </div>
    <p className="text-xs">{scope==='week'?'Week of '+label(week)+'. Your usual schedule returns next Monday.':'Replaces your usual schedule and any changes for this week. Skipped dates stay skipped.'}</p>
    <div className="grid grid-cols-7 gap-1">
      {WEEKDAYS.map(day=><button key={day} type="button" aria-pressed={day in times}
        className={'min-h-11 rounded-lg text-xs font-semibold '+(day in times?'bg-emerald-700 text-white':'border bg-white')}
        onClick={()=>set(day,day in times?null:plan.timetable[day] || Object.values(plan.timetable)[0])}>{day}</button>)}
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      {WEEKDAYS.filter(day=>day in times).map(day=><label key={day} className="flex items-center justify-between gap-2 text-sm">
        {day} · IST<input type="time" value={times[day]} className="min-w-0 rounded-lg border bg-white p-2 text-base" onChange={e=>set(day,e.target.value)}/>
      </label>)}
    </div>
    {!Object.keys(times).length && <p className="text-xs">Select a day or pause this plan.</p>}
    <div className="flex gap-2">
      <button className={active} type="button" disabled={busy || !Object.keys(times).length || Object.values(times).some(t=>!t)}
        onClick={()=>save({kind:scope,times,week})}>Save schedule</button>
      <button className={button} type="button" onClick={close}>Cancel</button>
    </div>
  </div>;
}

export default function WeeklySchedule({plan,offers}){
  const [open,setOpen]=useState(false);
  const [editing,setEditing]=useState(false);
  const today=indiaTime().date;
  const start=plan.starts>today?plan.starts:today;
  const week=mondayOf(start);
  const update=useServerFn(manageWeeklyPlan);
  const cache=useQueryClient();
  const mutation=useMutation({
    mutationFn:action=>update({data:{id:plan.id,revision:plan.revision,action}}),
    onSuccess:(res,action)=>{
      if(!res.ok)return toast.error('Schedule changed. Review the latest dates and retry.');
      if(['future','week'].includes(action.kind))setEditing(false);
      toast.success('Schedule saved. Existing bookings are unchanged.');
    },
    onError:()=>toast.error('Could not update this schedule. Try again.'),
    onSettled:()=>Promise.all(['my-trips','rides'].map(key=>cache.invalidateQueries({queryKey:[key]})))
  });
  const busy=mutation.isPending;
  return <section className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-emerald-950">
    <p className="flex items-center gap-2 text-xs font-semibold"><CalendarDays size={16}/>{plan.paused?'Paused':'Repeats weekly'} · {WEEKDAYS.filter(d=>plan.timetable[d]).join(', ')}</p>
    <h3 className="my-2 break-words text-sm font-semibold">{plan.origin} → {plan.destination}</h3>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={active} aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Hide schedule':'Manage schedule'}</button>
      <button type="button" disabled={busy} className={button} onClick={()=>mutation.mutate({kind:'pause',paused:!plan.paused})}>{plan.paused?'Resume':'Pause'}</button>
    </div>
    <p className="mt-2 text-xs leading-5">Rides with requests or confirmed passengers keep their original date and time, even when paused.</p>
    {open && <>
      {!editing ? <button type="button" className={button+' mt-3'} onClick={()=>setEditing(true)}>Edit days &amp; times</button> :
        <Editor key={plan.revision+'-'+week} plan={plan} week={week} busy={busy} close={()=>setEditing(false)} save={mutation.mutate}/>}
      <h4 className="mt-4 text-sm font-semibold">Next 7 days · IST</h4>
      {commuteWeek(start,WEEKDAYS).map(date=>{
        const ride=offers.find(o=>o.ride.date===date);
        const locked=ride?.requests.some(b=>['accepted','pending'].includes(b.status));
        const skip=plan.skipped.includes(date);
        const time=(plan.override_week===mondayOf(date)?plan.override_times:plan.timetable)[weekday(date)];
        const actual=ride?.ride.departure_time;
        const past=!canDepart(date,actual||time);
        const state=locked?'Booked or requested':skip?'Skipped':!time?'Off':past?'Passed':plan.paused?'Paused':!ride?'Not published':'';
        return <div key={date} className="mt-2 flex min-h-11 items-center justify-between gap-2 border-t border-emerald-100 pt-2 text-sm">
          <span>{label(date)} {actual || time}<small className="block">{state}</small></span>
          {!locked && (skip || (time && !past)) && <button type="button" disabled={busy || editing} className={button}
            onClick={()=>mutation.mutate({kind:'skip',date,skip:!skip})}>{skip?'Restore':'Skip date'}</button>}
        </div>;
      })}
      <p className="mt-2 text-xs">Publication depends on host verification and the four-rides-per-day limit.</p>
    </>}
  </section>;
}
