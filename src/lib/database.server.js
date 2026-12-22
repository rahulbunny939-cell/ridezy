import { createClient } from '@supabase/supabase-js';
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
      const patch = name === 'User' ? {role:fields.role} : {fields};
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
    integrations: { Core: { async SendEmail() { throw new Error('Transactional email provider is not configured'); } } },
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
  const verifiedPhone = data.user.phone_confirmed_at ? data.user.phone : null;
  return { user, verifiedPhone, db:database(client,user,false), scoped:database(client,user,true) };
}
