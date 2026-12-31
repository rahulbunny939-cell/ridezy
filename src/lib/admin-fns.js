import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from './auth-middleware';
import { indiaTime } from './departure';
import { columnsOf, EXPORTS, toCsv } from './export-columns';
import { currentRates, pricesRow } from './prices.server';
import { emailReady, notify, sendEmails } from './ride-events.server';
import { alertFor, pushReady, sendToDevices } from './push.server.js';
import { ratesDiff, ratesProblem, withRates } from './ride-pricing.js';
import { checked } from './supabase';
import { fareOf } from './trip-view';

const SHOWN = 50; // The longest waiting of each kind. The rest follow as these are handled.
const admin = (context) => context.user.role === 'admin';
const DENIED = { ok: false, reason: 'forbidden' };
const oldest = { sort: 'created_date', limit: SHOWN };
const ids = (...list) => [...new Set(list.flat().filter(Boolean))];

// Name, phone and email for each user id.
async function peopleBy(db, wanted) {
  if (!wanted.length) return () => null;
  const [profiles, users] = await Promise.all([
    db.entities.Profile.filter({ user_id: { $in: wanted } }), db.entities.User.filter({ id: { $in: wanted } })]);
  const people = new Map(users.map((u) => {
    const p = profiles.find((x) => x.user_id === u.id);
    return [u.id, { id: u.id, name: p?.name || u.full_name || u.email || 'No name yet', phone: p?.phone || '', email: u.email || '',
      verified: p?.mobile_verified === true, rides: Number(p?.completed_rides) || 0, rating: Number(p?.rating) || 0, role: u.role || 'user' }];
  }));
  return (id) => people.get(id) ?? null;
}
const tripOf = (b) => b && { from: b.from_location, to: b.to_location, date: b.date, time: b.departure_time };

async function safety(db) {
  const open = { status: 'open' };
  const [reports, total] = await Promise.all([db.entities.Report.filter(open, oldest), db.entities.Report.count(open)]);
  if (!reports.length) return { total, items: [] };
  const about = ids(reports.map((r) => r.reported_user_id)), booked = ids(reports.map((r) => r.booking_id));
  const coming = { status: 'accepted', date: { $gte: indiaTime().date } };
  const [who, trips, before, hosting, riding] = await Promise.all([
    peopleBy(db, ids(about, reports.map((r) => r.reporter_id))),
    booked.length ? db.entities.Booking.filter({ id: { $in: booked } }) : [],
    db.entities.Report.filter({ reported_user_id: { $in: about }, status: { $in: ['open', 'closed'] } }),
    db.entities.Booking.filter({ ...coming, driver_id: { $in: about } }),
    db.entities.Booking.filter({ ...coming, created_by_id: { $in: about } }),
  ]);
  return { total, items: reports.map((r) => {
    const id = r.reported_user_id;
    const next = [...hosting.filter((b) => b.driver_id === id), ...riding.filter((b) => b.created_by_id === id)]
      .filter((b) => b.ride_status !== 'completed').sort((a, b) => `${a.date}${a.departure_time}`.localeCompare(`${b.date}${b.departure_time}`))[0];
    return { kind: 'safety', id: r.id, since: r.created_date, person: who(id), by: who(r.reporter_id), text: r.reason, blocked: r.blocked === true,
      trip: tripOf(trips.find((b) => b.id === r.booking_id)),
      earlier: before.filter((x) => x.reported_user_id === id && x.id !== r.id && x.created_date <= r.created_date).map((x) => x.created_date),
      next: next && { ...tripOf(next), people: next.driver_id === id ? hosting.filter((b) => b.ride_id === next.ride_id).length : 0 } };
  }) };
}

// People back on the list after 3 missed pickups, and again after every 2 more following a warning.
async function missed(db) {
  const found = (await db.entities.Profile.filter({ no_show_count: { $gte: 3 } })).filter((p) => p.no_show_count >= (p.no_show_next ?? 3));
  if (!found.length) return { total: 0, items: [] };
  const shown = found.slice(0, SHOWN), wanted = ids(shown.map((p) => p.user_id));
  const [who, trips] = await Promise.all([peopleBy(db, wanted), db.entities.Booking.filter({ created_by_id: { $in: wanted }, no_show: true })]);
  return { total: found.length, items: shown.map((p) => {
    const mine = trips.filter((b) => b.created_by_id === p.user_id).sort((a, b) => b.date.localeCompare(a.date));
    return { kind: 'missed', id: p.id, since: mine[0]?.updated_date || p.updated_date || p.created_date, person: who(p.user_id), count: p.no_show_count, dates: mine.map((b) => b.date) };
  }) };
}

async function money(db) {
  const open = { payment_status: 'disputed' };
  const [rows, total] = await Promise.all([db.entities.Booking.filter(open, oldest), db.entities.Booking.count(open)]);
  const who = await peopleBy(db, ids(rows.map((b) => [b.driver_id, b.created_by_id]).flat()));
  return { total, items: rows.map((b) => ({ kind: 'pay', id: b.id, since: b.disputed_at || b.updated_date || b.created_date, amount: fareOf(b), trip: tripOf(b),
    host: who(b.driver_id), passenger: who(b.created_by_id), method: b.said_paid_at ? b.payment_method : '', said: b.said_paid_at || null })) };
}

async function papers(db) {
  const open = { verification_status: 'pending_review' };
  const [rows, total] = await Promise.all([db.entities.Profile.filter(open, { sort: 'submitted_at', limit: SHOWN }), db.entities.Profile.count(open)]);
  return { total, items: rows.map((p) => {
    const s = p.pending_documents;
    return { kind: 'id', id: p.id, since: p.submitted_at || p.created_date, person: { id: p.user_id, name: p.name || 'No name yet' }, gender: p.gender, office: p.office_name,
      submission: s && { id: s.submission_id, tier: s.tier, kind: s.kind, dl: s.dl, expiry: s.expiry, plate: s.plate } };
  }) };
}

async function help(db) {
  const open = { status: { $in: ['open', 'in_progress'] } };
  const [rows, total] = await Promise.all([db.entities.SupportTicket.filter(open, oldest), db.entities.SupportTicket.count(open)]);
  const who = await peopleBy(db, ids(rows.map((t) => t.user_id)));
  return { total, items: rows.map((t) => ({ kind: 'help', id: t.id, since: t.created_date, category: t.category, subject: t.subject, text: t.description || t.message || '',
    reply: t.admin_reply || '', person: who(t.user_id) })) };
}

const QUEUES = { admin: { safety, missed, pay: money, id: papers, help }, moderator: { id: papers, help }, verifier: { id: papers } };
const rank = (j) => (j.kind === 'safety' || j.category === 'safety' ? 0 : j.kind === 'missed' ? 1 : j.kind === 'pay' ? 2 : 3);

// Everything waiting for this member of staff: safety first, then money, then whoever has waited longest.
export const listWaiting = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({}))
.handler(async ({ context }) => {
  const queues = Object.entries(QUEUES[context.user.role] ?? {});
  const lists = await Promise.all(queues.map(([, load]) => load(context.db)));
  return { counts: Object.fromEntries(queues.map(([kind], i) => [kind, lists[i].total])),
    items: lists.flatMap((l) => l.items).sort((a, b) => rank(a) - rank(b) || Date.parse(a.since) - Date.parse(b.since)) };
});

export const closeReport = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({ id: z.string().uuid() }))
.handler(async ({ data, context }) => {
  if (!admin(context)) return DENIED;
  const report = await context.db.entities.Report.get(data.id);
  if (report?.status !== 'open') return { ok: false, reason: 'done' };
  await context.db.entities.Report.update(report.id, { status: 'closed', decision: 'no_action' });
  await context.log('Closed a report about {name}', 'No action', report.reported_user_id);
  return { ok: true };
});

export const warnMissed = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({ id: z.string().uuid() }))
.handler(async ({ data, context }) => {
  if (!admin(context)) return DENIED;
  const p = await context.db.entities.Profile.get(data.id), count = Number(p?.no_show_count) || 0;
  if (count < (p?.no_show_next ?? 3)) return { ok: false, reason: 'done' };
  await context.db.entities.Profile.update(p.id, { no_show_next: count + 2 });
  await notify(context.db, { userId: p.user_id, event: 'support', title: `You missed ${count} pickups`,
    body: "Hosts waited for you and drove on. If you can't make a ride, cancel it before pickup. Two more missed pickups and we'll suspend your account." });
  await context.log('Warned {name}', `Missed ${count} pickups`, p.user_id);
  return { ok: true };
});

// Ends a payment problem for good and tells both people.
export const decidePayment = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({ id: z.string().uuid(), paid: z.boolean() }))
.handler(async ({ data, context }) => {
  const { db, client } = context;
  if (!admin(context)) return DENIED;
  // Changes it only while it's still open, so two admins can't decide differently.
  const row = await checked(client.from('bookings').update({ fields: { payment_status: data.paid ? 'paid' : 'not_paid', settled_at: new Date().toISOString() } })
    .eq('id', data.id).eq('fields->>payment_status', 'disputed').select('id').maybeSingle());
  if (!row) return { ok: false, reason: 'done' };
  const b = await db.entities.Booking.get(data.id), fare = `₹${fareOf(b)}`, first = (name) => (name || 'your co-rider').split(' ')[0];
  const tell = (userId, body) => notify(db, { userId, event: 'support', title: data.paid ? 'Payment settled' : 'Payment not received', body, bookingId: b.id, rideId: b.ride_id });
  await Promise.all(data.paid
    ? [tell(b.driver_id, `We checked, and ${first(b.rider_name)} paid you ${fare}. The ride is settled.`), tell(b.created_by_id, `We checked, and your ${fare} payment to ${first(b.driver_name)} is confirmed.`)]
    : [tell(b.driver_id, `We checked, and ${fare} from ${first(b.rider_name)} wasn't paid. We asked them to pay you directly.`), tell(b.created_by_id, `We checked, and ${fare} to ${first(b.driver_name)} wasn't paid. Please pay them directly.`)]);
  await context.log(data.paid ? 'Marked a payment from {name} as paid' : 'Marked a payment from {name} as not paid', `${fare}, ride on ${b.date}`, b.created_by_id);
  return { ok: true };
});

// --- People -----------------------------------------------------------------
export const peopleCounts = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({}))
.handler(async ({ context }) => {
  if (!admin(context)) return { total: 0, active: 0 };
  const { User, Profile } = context.db.entities;
  const [total, active] = await Promise.all([User.count({}), Profile.count({ last_login_at: { $gte: new Date(Date.now() - 7 * 86400000).toISOString() } })]);
  return { total, active };
});

export const getPerson = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({ user_id: z.string().uuid() }))
.handler(async ({ data, context }) => {
  if (!admin(context)) return null;
  const { db, client } = context;
  const [user, [profile], acts, reports] = await Promise.all([db.entities.User.get(data.user_id), db.entities.Profile.filter({ user_id: data.user_id }),
    checked(client.from('ridezy_activity').select().eq('subject_id', data.user_id).order('id', { ascending: false }).limit(30)),
    db.entities.Report.filter({ reported_user_id: data.user_id, status: { $in: ['open', 'closed'] } }, { limit: 30 })]);
  if (!user) return null;
  const who = await peopleBy(db, ids(acts.map((a) => a.actor_id), reports.map((r) => r.reporter_id))), name = (id) => who(id)?.name || 'someone who left';
  const history = [...acts.map((a) => ({ at: a.at, text: `${a.action.replace(' {name}', '')} by ${name(a.actor_id)}`, detail: a.detail })),
    ...reports.map((r) => ({ at: r.created_date, text: `Reported by ${name(r.reporter_id)}`, detail: r.reason }))].sort((a, b) => b.at.localeCompare(a.at));
  return { id: user.id, name: profile?.name || user.full_name || '', email: user.email || '', phone: profile?.phone || '', role: user.role, joined: user.created_date,
    rides: Number(profile?.completed_rides) || 0, rating: Number(profile?.rating) || 0, missed: Number(profile?.no_show_count) || 0, left: profile?.account_status === 'deactivated',
    last_login_at: profile?.last_login_at || null, suspended_at: user.suspended_at || null, suspended_reason: user.suspended_reason || '', history };
});

export const setRole = createServerFn({ method: 'POST' }).middleware([requireUser])
.validator(z.object({ user_id: z.string().uuid(), role: z.enum(['admin', 'verifier', 'moderator', 'user']) }))
.handler(async ({ data, context }) => {
  if (!admin(context)) return DENIED;
  const reason = await checked(context.client.rpc('ridezy_set_role', { p_actor: context.user.id, p_person: data.user_id, p_role: data.role }));
  if (reason !== 'ok') return { ok: false, reason };
  if (data.role !== 'user') await notify(context.db, { userId: data.user_id, event: 'admin', title: `You're now ${data.role === 'admin' ? 'an admin' : `a ${data.role}`} on Ridezy`,
    body: 'Open Admin to see what is waiting. You need the second login step to see ID photos.' });
  return { ok: true };
});

// --- Manage -----------------------------------------------------------------
const price = z.object({ min: z.number(), initial: z.number(), max: z.number() });
export const setRates = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({ category: z.enum(["Metro","Regional","Intercity"]).default("Metro"), Car: price, Bike: price }))
.handler(async ({ data, context }) => {
  if (!admin(context)) return DENIED;
  const problem = ratesProblem(data,data.category);
  if (problem) return { ok: false, reason: problem };
  const { AppConfig } = context.db.entities, row = await pricesRow(context.db);
  const rates = await currentRates(context.db);
  const next = withRates(data,data.category);
  const changes = ratesDiff(rates[data.category], next);
  rates[data.category] = next;
  if (row) await AppConfig.update(row.id, { rates });
  else await AppConfig.create({ key: 'prices', rates });
  for (const [name, change] of changes) await context.log(`${data.category} ${name} price`, change);
  return { ok: true };
});

export const messageAudience = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({}))
.handler(async ({ context }) => {
  if (!admin(context)) return null;
  const { client } = context;
  const [sizes, unsent] = await Promise.all([checked(client.rpc('ridezy_audience_sizes')),
    checked(client.from('ridezy_message_batches').select('message_id').is('sent_at', null).limit(1))]);
  return { sizes, emailReady: emailReady(), unsent: unsent[0]?.message_id ?? null };
});

const message = z.object({ title: z.string().trim().min(1).max(60), body: z.string().trim().min(1).max(300), email: z.boolean() });
const emailText = (body) => `${body}\n\nYou get this because email alerts are on. To stop them, open Profile, then Alerts, on Ridezy.`;
export const testMessage = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(message)
.handler(async ({ data, context }) => {
  if (!admin(context)) return DENIED;
  await notify(context.db, { userId: context.user.id, event: 'message', title: data.title, body: data.body });
  if (data.email && emailReady() && context.user.email) await sendEmails({ key: crypto.randomUUID(), emails: [context.user.email], subject: data.title, body: emailText(data.body) });
  return { ok: true };
});

export const sendMessage = createServerFn({ method: 'POST' }).middleware([requireUser])
.validator(message.extend({ id: z.string().uuid(), audience: z.enum(['everyone', 'hosts', 'passengers', 'unverified']) }))
.handler(async ({ data, context }) => {
  if (!admin(context)) return DENIED;
  const email = data.email && emailReady(), push = pushReady();
  const people = await checked(context.client.rpc('ridezy_send_message', { p_id: data.id, p_actor: context.user.id, p_audience: data.audience,
    p_title: data.title, p_body: data.body, p_email: email, p_push: push }));
  return { ok: true, people, more: email || push };
});

// Sends waiting emails and device alerts for a few seconds and says how many batches are left. The page calls it until none are.
export const deliverMessage = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({ id: z.string().uuid() }))
.handler(async ({ data, context }) => {
  if (!admin(context)) return DENIED;
  const { client } = context, stop = Date.now() + 6000;
  const mark = (batch, fields) => checked(client.from('ridezy_message_batches').update(fields).eq('message_id', data.id).eq('batch', batch));
  const text = await checked(client.from('ridezy_messages').select('title,body').eq('id', data.id).single());
  while (Date.now() < stop) {
    const next = await checked(client.rpc('ridezy_claim_batch', { p_message: data.id }));
    if (!next) break;
    try { await sendEmails({ key: `${data.id}-${next.batch}`, emails: next.emails, subject: text.title, body: emailText(text.body) }); }
    catch (error) { await mark(next.batch, { claimed_at: null }); throw error; }
    // Last: a device that misses one still has it in the bell, so it's never a reason to send the emails again.
    await sendToDevices(client, next.devices, alertFor({ ...text, event: 'message', rideId: data.id })).catch(() => console.warn('Device alerts failed'));
    await mark(next.batch, { sent_at: new Date().toISOString() });
  }
  const { count, error } = await client.from('ridezy_message_batches').select('batch', { count: 'exact', head: true }).eq('message_id', data.id).is('sent_at', null);
  if (error) throw error;
  return { ok: true, left: count };
});

const MOST_ROWS = 20000;
const range = z.object({ what: z.enum(Object.keys(EXPORTS)), from: z.string().date(), to: z.string().date() });
const args = (data) => ({ p_what: data.what, p_from: data.from, p_to: data.to });
export const countDownload = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(range)
.handler(async ({ data, context }) => (admin(context) ? { rows: Number(await checked(context.client.rpc('ridezy_export_count', args(data)))), most: MOST_ROWS } : { rows: 0, most: 0 }));

export const downloadData = createServerFn({ method: 'POST' }).middleware([requireUser])
.validator(range.extend({ private: z.boolean(), reason: z.string().trim().max(200) }))
.handler(async ({ data, context }) => {
  if (!admin(context)) return DENIED;
  if (data.private && data.reason.length < 3) return { ok: false, reason: 'why' };
  if (data.private && !context.secondStep) return { ok: false, reason: 'second_step' };
  const rows = Number(await checked(context.client.rpc('ridezy_export_count', args(data))));
  if (rows > MOST_ROWS) return { ok: false, reason: 'too_many' };
  // Written down first: no record, no file.
  await context.log(`Downloaded ${EXPORTS[data.what].name.toLowerCase()}`, `${data.from} to ${data.to}, ${rows} ${rows === 1 ? 'row' : 'rows'}${data.private ? `, with phones and emails: ${data.reason}` : ''}`);
  const items = await checked(context.client.rpc('ridezy_export', { ...args(data), p_private: data.private }));
  return { ok: true, name: `ridezy-${data.what}-${data.from}-to-${data.to}.csv`, csv: toCsv(items, columnsOf(data.what, data.private)) };
});

export const listStaff = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({}))
.handler(async ({ context }) => {
  if (!admin(context)) return { items: [] };
  const { db, client, user } = context;
  const staff = await db.entities.User.filter({ role: { $in: ['admin', 'moderator', 'verifier'] } }, { sort: 'role' });
  const who = await peopleBy(db, staff.map((s) => s.id));
  return { items: await Promise.all(staff.map(async (s) => {
    const { factors } = await checked(client.auth.admin.mfa.listFactors({ userId: s.id }));
    return { id: s.id, name: who(s.id).name, role: s.role, me: s.id === user.id, on: factors.some((f) => f.status === 'verified') };
  })) };
});

export const listActivity = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({ before: z.number().int().positive().nullable() }))
.handler(async ({ data, context }) => {
  if (!admin(context)) return { items: [] };
  const size = 30;
  let query = context.client.from('ridezy_activity').select().order('id', { ascending: false }).limit(size);
  if (data.before) query = query.lt('id', data.before);
  const rows = await checked(query);
  const who = await peopleBy(context.db, ids(rows.map((a) => [a.actor_id, a.subject_id]).flat()));
  return { next: rows.length === size ? rows.at(-1).id : null, items: rows.map((a) => ({ id: a.id, at: a.at, detail: a.detail, by: who(a.actor_id)?.name || 'Someone who left',
    text: a.action.replace('{name}', who(a.subject_id)?.name || 'someone who left') })) };
});
