import { registerHooks } from 'node:module';

// Run the real server functions without the framework, network or database.
const stubs = {
  '@tanstack/react-start': `export const createServerFn = () => {
    const fn = { middleware:()=>fn, validator:()=>fn, handler:run=>run }; return fn; };`,
  '@/lib/auth-middleware': 'export const requireUser = null;',
  './auth-middleware': 'export const requireUser = null;',
  './supabase': 'export const checked = async request => { const {data,error} = await request; if (error) throw error; return data; };',
  './road-routes.server.js': `export const verifyCommute = async()=>({distance:12});
    export const verifyRoute = verifyCommute, getRoadRoutes = verifyCommute;`,
};
registerHooks({
  resolve(name, context, next) {
    if (stubs[name]) return { url:'data:text/javascript,'+encodeURIComponent(stubs[name]), shortCircuit:true };
    if (name.startsWith('@/')) return next(new URL('../src/'+name.slice(2)+'.js', import.meta.url).href, context);
    if (/^\.\/[\w.-]+$/.test(name) && !/\.m?js$/.test(name)) return next(name+'.js', context);
    return next(name, context);
  },
});
const api = { ...await import('../src/lib/server-fns.js'), ...await import('../src/lib/trip-actions.js'),
  ...await import('../src/lib/account-fns.js'),
  ...await import('../src/lib/support-fns.js'), ...await import('../src/lib/admin-fns.js'), ...await import('../src/lib/verification-fns.js') };
const { indiaTime } = await import('../src/lib/departure.js');

const day = 86400000;
export const future = new Date(Date.now() + 2*day).toISOString().slice(0,10);
const expiry = indiaTime(new Date(Date.now() + 300*day)).date;
const plate = 'TS09AB1234', licence = 'TS0920150001234';

export function setup() {
  const rows = {}, hits = {}, removed = [], files = [], erased = [], now = new Date().toISOString();
  let next = 1;
  const matches = (row, filters) => Object.entries(filters).every(([k,v]) =>
    v?.$in ? v.$in.includes(row[k]) : v?.$ne !== undefined ? row[k] !== v.$ne :
    v?.$gte !== undefined ? row[k] >= v.$gte : row[k] === v);
  const repo = (name, user, scoped) => {
    const table = rows[name] ??= [];
    const mine = row => !scoped || row.created_by_id === user;
    return {
      get: async id => table.find(r=>r.id===id) ?? null,
      filter: async (filters={}) => table.filter(r=>mine(r) && matches(r,filters)),
      count: async filters => table.filter(r=>matches(r,filters)).length,
      create: async fields => { const row={...fields,id:name+next++,created_by_id:user,created_date:now}; table.push(row); return row; },
      update: async (id,patch) => Object.assign(table.find(r=>r.id===id),patch),
      updateMany: async (filters,{$set,$inc={}}) => { for (const r of table) if (mine(r) && matches(r,filters)) {
        Object.assign(r,$set); for (const [k,n] of Object.entries($inc)) r[k] = (r[k] || 0) + n; } },
    };
  };
  const names = ['Profile','Ride','Booking','Report','PillionRequest','Notification','RideAlert','User','SupportTicket','Buddy','ChatMessage','ReductionRequest','AppConfig'];
  // Direct queries: enough of the database client to filter, change and add rows.
  const tables = { bookings:'Booking', profiles:'Profile' };
  const query = name => {
    const table = rows[tables[name] ?? name] ??= [], checks = [];
    let patch, sort;
    const run = () => { const found = table.filter(r=>checks.every(ok=>ok(r))); if (patch) found.forEach(r=>Object.assign(r,patch));
      return sort ? found.sort((a,b)=>b[sort]-a[sort]) : found; };
    const q = { select:()=>q, limit:()=>q, order:k=>{ sort=k; return q; }, update:p=>{ patch=p.fields ?? p; return q; },
      insert:async row=>{ table.push({id:next++,at:new Date().toISOString(),...row}); return {}; },
      eq:(k,v)=>{ const key=k.replace('fields->>',''); if (key!=='updated_date') checks.push(r=>r[key]===v); return q; },
      gte:(k,v)=>{ checks.push(r=>r[k]>=v); return q; },
      is:(k,v)=>{ checks.push(r=>(r[k] ?? null)===v); return q; }, lt:(k,v)=>{ checks.push(r=>r[k]<v); return q; },
      single:async()=>({data:run()[0]}), maybeSingle:async()=>({data:run()[0] ?? null}),
      then:(done,fail)=>Promise.resolve().then(()=>{ const data=run(); return {data,count:data.length}; }).then(done,fail) };
    return q;
  };
  const as = id => {
    const make = scoped => ({ entities:Object.fromEntries(names.map(n=>[n,repo(n,id,scoped)])), integrations:{Core:{SendEmail:async()=>{}}} });
    return { db:make(false), scoped:make(true), user:{id}, secondStep:true,
      log: async (action,detail='',subject=null) => { (rows.ridezy_activity ??= []).push({id:next++,at:new Date().toISOString(),actor_id:id,action,detail,subject_id:subject}); },
      claimRequest: async rid => { const r=rows.PillionRequest.find(r=>r.id===rid && r.status==='open'); if (r) Object.assign(r,{status:'matched',matched_host_id:id}); return !!r; },
      // Follows ridezy_segment_change for a ride without route stops. Each call is one step, like the locked database function.
      changeSegment: async (ride,action,booking,pin,available,actor=id) => {
        const r = rows.Ride.find(r=>r.id===ride.id), b = booking && rows.Booking.find(b=>b.id===booking.id);
        if (!r || (action!=='capacity' && !b)) return 'missing';
        const used = rows.Booking.filter(b=>b.ride_id===r.id && b.status==='accepted').length;
        let left = r.seats_available;
        if (r.created_by_id!==actor && !(action==='cancel' && b.created_by_id===actor)) return 'forbidden';
        if (action==='capacity') left = Math.min(r.seats_total-used,available);
        else if (action==='accept') {
          if (b.status!=='pending' || r.status==='closed') return 'closed';
          if (left<1) return 'full';
          b.status='accepted'; left--;
        } else {
          if (['in_progress','completed'].includes(b.ride_status) || !['pending','accepted'].includes(b.status) || (action==='decline' && b.status!=='pending')) return 'closed';
          if (b.status==='accepted') left++;
          Object.assign(b,{status:'declined',cancelled_by:r.created_by_id===actor?'driver':'rider'});
        }
        Object.assign(r,{seats_available:left,available_seats:left,status:r.status==='closed'?'closed':left?'active':'full'});
        return 'ok';
      },
      // The one direct query in the trip actions: change a booking that is still accepted.
      client:{ rpc:async(name,args)=>{
        if (name==='ridezy_within_limit') { hits[args.p_key]=(hits[args.p_key] ?? 0)+1; return {data:hits[args.p_key]<=args.p_limit}; }
        erased.push(name+':'+args.uid); return {}; },
        auth:{admin:{deleteUser:async uid=>{ erased.push('login:'+uid); return {}; }}}, storage:{ from:()=>({
        createSignedUrl:async path=>({data:{signedUrl:'signed:'+path}}),
        createSignedUrls:async paths=>({data:paths.map(path=>({path,signedUrl:'signed:'+path}))}),
        list:async folder=>({data:files.filter(f=>f.startsWith(folder+'/')).map(f=>f.slice(folder.length+1)).slice(0,100)
          .map(name=>({name:name.split('/')[0],id:name.includes('/')?null:name}))}),
        remove:async paths=>{ removed.push(...paths); for (const p of paths) if (files.includes(p)) files.splice(files.indexOf(p),1); return {}; } }) }, from:query },
      createMatchedBooking:(req,fields)=>repo('Booking',req.created_by_id).create(fields) };
  };
  as('setup');
  const phones = { host:'9000000000', rider:'8000000000', other:'7000000000' };
  for (const [id,phone] of Object.entries(phones)) rows.Profile.push({ id:'p-'+id, user_id:id, created_by_id:id, name:id, phone,
    email:id+'@example.com', mobile_verified:true, person_verified:true, verification_status:'verified',
    licence_verified:true, rc_verified:true, approved_dl:licence, approved_plate:plate, approved_expiry:expiry, email_alerts:false });
  rows.Ride.push({ id:'ride', created_by_id:'host', created_date:now, status:'active', trip_type:'intercity',
    vehicle_type:'Car', number_plate:plate, from_location:'Alpha', to_location:'Beta', date:future, departure_time:'09:00',
    seats_total:3, seats_available:3, price_per_seat:75, start_lat:17, start_lng:78, end_lat:17.1, end_lng:78.1,
    commute_path:[[78,17],[78.1,17.1]] });
  const call = (name,id,data={}) => api[name]({ data, context:as(id) });
  for (const id of Object.keys(phones)) rows.User.push({ id, email:id+'@example.com', role:'user' });
  return { api, rows, removed, files, erased, as, call,
    block: (by,who) => call('submitReport',by,{reported_user_id:who,blocked:true}),
    request: id => call('requestSeat',id,{ride_id:'ride',pickup_junction:'Alpha'}),
    broadcast: id => { const row={ id:'req-'+id, created_by_id:id, user_id:id, user_name:id, created_date:now, status:'open',
      from_location:'Alpha', to_location:'Beta', date:future, departure_time:'09:00',
      start_lat:17, start_lng:78, end_lat:17.1, end_lng:78.1 }; rows.PillionRequest.push(row); return row.id; } };
}
