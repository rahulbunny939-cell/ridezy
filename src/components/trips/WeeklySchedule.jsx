import {useState} from 'react';
import {useMutation,useQueryClient} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Segments} from '@/components/ui/segments';
import {formatTime,shortLocation} from '@/lib/format';
import {manageWeeklyPlan} from '@/lib/server-fns';
import {commuteWeek,mondayOf,weekday,WEEKDAYS} from '@/lib/commute-week';
import {indiaTime,canDepart} from '@/lib/departure';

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
  return <div className="mt-4 space-y-4">
    <Segments label="Which weeks to change" value={scope} onChange={setScope} className="flex" options={[['week','This week'],['future','Every week']]}/>
    <p className="text-[15px] text-hint">{scope==='week'?'Week of '+label(week)+'. Your usual times return next Monday.':'Replaces your usual times and any changes for this week. Skipped days stay skipped.'}</p>
    <div className="grid grid-cols-7 gap-1">
      {WEEKDAYS.map(day=><button key={day} type="button" aria-pressed={day in times}
        className={'min-h-11 rounded-xl border text-sm font-bold '+(day in times?'border-ink bg-ink text-paper':'border-rule')}
        onClick={()=>set(day,day in times?null:plan.timetable[day] || Object.values(plan.timetable)[0])}>{day}</button>)}
    </div>
    <div>
      {WEEKDAYS.filter(day=>day in times).map(day=><label key={day} className="flex min-h-[58px] items-center justify-between gap-3 border-t border-rule font-bold">
        {day}<input type="time" value={times[day]} className="h-11 min-w-0 rounded-xl border border-edge bg-paper px-3 text-base font-medium" onChange={e=>set(day,e.target.value)}/>
      </label>)}
    </div>
    {!Object.keys(times).length && <p className="text-[15px] text-hint">Pick a day, or pause the plan.</p>}
    <Button type="button" variant="brand" size="xl" className="w-full" disabled={busy || !Object.keys(times).length || Object.values(times).some(t=>!t)}
      onClick={()=>save({kind:scope,times,week})}>Save</Button>
    <Button type="button" variant="quiet" size="xl" className="w-full text-base" onClick={close}>Back</Button>
  </div>;
}

const LINK='min-h-11 px-1 font-bold text-jade underline underline-offset-4 disabled:opacity-50';

export default function WeeklySchedule({plan,offers}){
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
      toast.success('Saved. Booked rides are unchanged.');
    },
    onError:()=>toast.error('Could not update this schedule. Try again.'),
    onSettled:()=>Promise.all(['my-trips','rides'].map(key=>cache.invalidateQueries({queryKey:[key]})))
  });
  const busy=mutation.isPending;
  return <div className="p-5 text-base leading-normal text-ink md:p-6">
    <h2 className="pr-14 font-heading text-[26px] font-bold leading-tight tracking-[-.045em] md:pr-0">{plan.paused?'Weekly commute paused':'Weekly commute'}</h2>
    <p className="mt-1.5 pr-14 text-[15px] text-hint [overflow-wrap:anywhere] md:pr-0">{shortLocation(plan.origin)} to {shortLocation(plan.destination)}</p>
    {editing ? <Editor key={plan.revision+'-'+week} plan={plan} week={week} busy={busy} close={()=>setEditing(false)} save={mutation.mutate}/> : <>
      <ul className="mt-3">{commuteWeek(start,WEEKDAYS).map(date=>{
        const ride=offers.find(o=>o.ride.date===date);
        const locked=ride?.requests.some(b=>['accepted','pending'].includes(b.status));
        const skip=plan.skipped.includes(date);
        const time=(plan.override_week===mondayOf(date)?plan.override_times:plan.timetable)[weekday(date)];
        const actual=ride?.ride.departure_time;
        const past=!canDepart(date,actual||time);
        const state=locked?'booked or requested':skip?'Skipped':!time?'Off':past?'left already':plan.paused?'Paused':!ride?'not published yet':'';
        const only=['Skipped','Off','Paused'].includes(state);
        return <li key={date} className="flex min-h-[54px] items-center justify-between gap-3 border-t border-rule">
          <span><strong>{label(date)}</strong> <span className="ml-1.5 text-[15px] text-hint">{only?state:[formatTime(actual||time),state].filter(Boolean).join(', ')}</span></span>
          {!locked && (skip || (time && !past)) && <button type="button" disabled={busy} className={LINK} aria-label={(skip?'Restore ':'Skip ')+label(date)}
            onClick={()=>mutation.mutate({kind:'skip',date,skip:!skip})}>{skip?'Restore':'Skip'}</button>}
        </li>;
      })}</ul>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button type="button" variant="quiet" size="xl" className="px-2 text-base" onClick={()=>setEditing(true)}>Edit times</Button>
        <Button type="button" variant="quiet" size="xl" className="px-2 text-base" disabled={busy} onClick={()=>mutation.mutate({kind:'pause',paused:!plan.paused})}>{plan.paused?'Resume':'Pause'}</Button>
      </div>
      <p className="mt-3 text-[15px] text-hint">Booked days keep their time, even when paused. New days go live while you&apos;re verified and under 4 rides a day.</p>
    </>}
  </div>;
}
