import { SendEmail } from './ride-events.server';
export function serverClient() { return createClient(url,process.env.SUPABASE_SECRET_KEY,options); }
import { createClient } from '@supabase/supabase-js';
import { getRequestHeader, getRequestIP } from '@tanstack/react-start/server';
import { pushTo } from './push.server.js';
import { withinLimit } from './rate-limit.server';
import { checked, key, url } from './supabase';

const tables = {
  "Profile": "profiles",
  "Ride": "rides",
  "Booking": "bookings",
  "ChatMessage": "chat_messages",
  "Notification": "notifications",
  "PillionRequest": "pillion_requests",
  "RideAlert": "ride_alerts",
  "SupportTicket": "support_tickets",
  "Report": "reports",
  "Buddy": "buddies",
  "AppConfig": "app_config",
  "ReductionRequest": "reduction_requests",
  "User": "ridezy_users"
};
const options = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };

function flatten(row) {
  if (!row) return null;
  const { fields, ...meta } = row;
  return { ...fields, ...meta };
}

function repository(client, name, user, scoped) {
  const from = () => client.from(tables[name]);
  const column = k => name === 'User' || ['id','created_by_id','created_date','updated_date'].includes(k)
    ? k : (k === 'no_show_count' ? 'fields->' : 'fields->>') + k;
  function where(query, filters) {
    if (scoped) query = query.eq('created_by_id', user.id);
    for (const [k,v] of Object.entries(filters)) {
      const c = column(k);
      if (v?.$in) query = query.in(c, v.$in);
      else if (v?.$ne !== undefined) {
        // These constants are supplied by the server's ride and notification filters.
        if (![true,'closed'].includes(v.$ne)) throw new Error('Unsupported filter');
        query = query.or(c+'.is.null,'+c+'.neq.'+v.$ne);
      } else if (v?.$gte !== undefined) query = query.gte(c, v.$gte);
      else if (v === null) query = query.is(c, null);
      else if (v !== undefined) query = query.eq(c,v);
    }
    return query;
  }
  return {
    async get(id) {
      return flatten(await checked(where(from().select(), {id}).maybeSingle()));
    },
    async filter(filters = {}, {sort = '-created_date', limit = 1000, skip = 0} = {}) {
      const q = where(from().select(), filters)
        .order(column(sort.replace(/^-/,'')), {ascending: !sort.startsWith('-')})
        .range(skip, skip + limit - 1);
      return (await checked(q)).map(flatten);
    },
    async count(filters) {
      const { count, error } = await where(from().select('id', {count:'exact', head:true}), filters);
      if (error) throw error;
      return count;
    },
    async create(fields) {
      return flatten(await checked(from().insert({ fields, created_by_id:user.id }).select().single()));
    },
    async update(id, fields) {
      const patch = name === 'User' ? fields : {fields};
      return flatten(await checked(where(from().update(patch), {id}).select().single()));
    },
    async updateMany(filters, changes) {
      if (!Object.keys(filters).length) throw new Error('Missing filter');
      return checked(where(from().update({fields:changes.$set ?? changes}), filters));
    },
  };
}

function database(client,user,scoped) {
  return {
    entities: Object.fromEntries(Object.keys(tables).map(name => [name,repository(client,name,user,scoped)])),
    integrations: { Core: { SendEmail }, push: (userId, alert) => pushTo(client, userId, alert) },
  };
}

export async function authenticate(header) {
  const token = header?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;
  const auth = createClient(url,key,options).auth;
  const { data, error } = await auth.getUser(token);
  if (error || !data.user) return null;
  const level = await checked(auth.mfa.getAuthenticatorAssuranceLevel(token));
  if (level.nextLevel === 'aal2' && level.currentLevel !== 'aal2') return null;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error('Missing server-only SUPABASE_SECRET_KEY');
  const client = createClient(url,secret,options);
  const user = await checked(client.from('ridezy_users').select().eq('id',data.user.id).single());
  if (user.suspended_at) return { suspended: true };
  const verifiedPhone = data.user.phone_confirmed_at ? data.user.phone : null;
  const createMatchedBooking = (request, fields) =>
    repository(client, 'Booking', { id: request.created_by_id }, true).create(fields);
  // Marks an open request as taken. The status check and the change are one step, so only one host can win.
  const claimRequest = async id => Boolean(await checked(client.from('pillion_requests')
    .update({fields:{status:'matched',matched_host_id:user.id}}).eq('id',id).eq('fields->>status','open').select('id').maybeSingle()));
  const changeSegment = (ride, action, booking = null, pin = null, available = null, actor = user.id) =>
    checked(client.rpc('ridezy_segment_change', { p_ride: ride.id, p_actor: actor, p_action: action,
      p_booking: booking?.id ?? null, p_pin: pin, p_available: available }));
  // What staff did, for Manage, Activity. {name} in the action is filled in with the subject's name when it's shown.
  const log = (action, detail = '', subject = null) =>
    checked(client.from('ridezy_activity').insert({ actor_id: user.id, action, detail, subject_id: subject }));
  return { client, user, secondStep: level.currentLevel === 'aal2', log, verifiedPhone, changeSegment, createMatchedBooking, claimRequest, db:database(client,user,false), scoped:database(client,user,true) };
}

// Vercel sets x-real-ip itself, so a visitor can't fake it there.
export const visitorAllowed = (name, limit, seconds) =>
  withinLimit(serverClient(), name, getRequestHeader('x-real-ip') || getRequestIP(), limit, seconds);

export async function publicRates() {
  const { currentRates } = await import('./prices.server');
  return currentRates(database(serverClient(), null, false));
}

export const publicAppConfig = async () =>
  (await database(serverClient(), null, false).entities.AppConfig.filter({ key: 'global' }, { limit: 1 }))[0];

export async function searchPublicRides(search) {
  const { guestRides } = await import('./guest-rides.js');
  const client = createClient(url, process.env.SUPABASE_SECRET_KEY, options);
  const { Ride, Profile } = database(client, null, false).entities;
  const rides = await Ride.filter({
    date: search.date, trip_type: search.mode, vehicle_type: search.vehicle, status: 'active', paused: { $ne: true },
    women_only: { $ne: true }, office_only: { $ne: true },
  }, { sort: 'departure_time', limit: 500 });
  if (!rides.length) return [];
  const ids = [...new Set(rides.map(r => r.created_by_id).filter(Boolean))];
  if (!ids.length) return [];
  const inactive = await Profile.filter({ user_id: { $in: ids }, account_status: 'deactivated' });
  const blocked = new Set(inactive.map(p => p.user_id));
  const visible=rides.filter(r=>!r.schedule_hold && r.created_by_id && !blocked.has(r.created_by_id));
  const {matchCommutes}=await import('./commute.server.js');
  const matches=await matchCommutes(visible,search.origin,search.destination);
  return [...matches.map(r=>({id:r.id,time:r.departure_time,vehicle:r.vehicle_type,seats:r.match.seats,
    price:r.match.price,walkIn:r.match.walkIn,walkOut:r.match.walkOut})),
    ...guestRides(visible.filter(r=>!r.auto_commute),search)].slice(0,20);
}
