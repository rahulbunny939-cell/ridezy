export const WEEKDAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
export const DEFAULT_DAYS = WEEKDAYS.slice(0,6);

// Calendar dates stay independent of browser and server time zones.
export function commuteWeek(start, days = DEFAULT_DAYS) {
  const date = new Date(start + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== start) return [];
  if (!Array.isArray(days) || !days.length || new Set(days).size !== days.length ||
      days.some(day => !WEEKDAYS.includes(day))) return [];
  const dates = [];
  for (let i = 0; i < 7; i++) {
    if (days.includes(WEEKDAYS[(date.getUTCDay()+6)%7])) dates.push(date.toISOString().slice(0,10));
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return dates;
}


export function mondayOf(date) {
  const day = new Date(date+'T00:00:00Z');
  day.setUTCDate(day.getUTCDate()-(day.getUTCDay()+6)%7);
  return day.toISOString().slice(0,10);
}
export const weekday = date => WEEKDAYS[(new Date(date+'T00:00:00Z').getUTCDay()+6)%7];

export function planPatch(plan,action,today) {
  const start=plan.starts>today?plan.starts:today;
  const week=mondayOf(start);
  if(action.kind==='pause')return {paused:action.paused};
  if(action.kind==='skip'){
    if(!commuteWeek(start,WEEKDAYS).includes(action.date))return null;
    const dates=new Set(plan.skipped.filter(d=>d>=today));
    if(action.skip)dates.add(action.date);else dates.delete(action.date);
    return {skipped:[...dates].sort()};
  }
  const times=action.times;
  if(!times || !Object.keys(times).length || Object.entries(times).some(([day,time])=>
    !WEEKDAYS.includes(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)))return null;
  if(action.kind==='week')return action.week===week ? {override_week:week,override_times:times} : null;
  if(action.kind==='future')return {timetable:times,override_week:null,override_times:null};
  return null;
}
