import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, future } from './server-harness.js';
import { ratesProblem, ratesDiff, withRates, RATES } from '../src/lib/ride-pricing.js';
import { columnsOf, toCsv } from '../src/lib/export-columns.js';

const HOUR = 3600000, ago = (hours) => new Date(Date.now() - hours * HOUR).toISOString();
const as = (s, role, name, data = {}, change) => {
  const context = s.as('other');
  context.user.role = role;
  change?.(context);
  return s.api[name]({ data, context });
};
const admin = (s, name, data, change) => as(s, 'admin', name, data, change);
const alerts = (s, id) => s.rows.Notification.filter((n) => n.user_id === id);
const done = (s) => (s.rows.ridezy_activity ?? []).map((a) => a.action);
const profile = (s, id) => s.rows.Profile.find((p) => p.user_id === id);
async function finished() {
  const s = setup();
  await s.request('rider');
  await s.call('respondToBooking', 'host', { booking_id: s.rows.Booking[0].id, action: 'accept' });
  Object.assign(s.rows.Booking[0], { ride_status: 'completed', completed_at: ago(1), driver_name: 'Vikram Singh', rider_name: 'Asha Rao', price_per_seat: 88 });
  s.rows.Notification.length = 0;
  return s;
}

test('a report reaches admins with the trip, and a plain block does not', async () => {
  const s = await finished(), [b] = s.rows.Booking;
  s.rows.User.find((u) => u.id === 'other').role = 'admin';
  await s.call('submitReport', 'rider', { reported_user_id: 'host', blocked: true });
  assert.equal((await admin(s, 'listWaiting')).counts.safety, 0);
  await s.call('submitReport', 'rider', { reported_user_id: 'host', reported_name: 'Fake name', reason: 'On the phone', blocked: true, booking_id: b.id });
  assert.deepEqual(alerts(s, 'other').map((n) => [n.title, n.event]), [['New safety report', 'admin']]);
  const [job] = (await admin(s, 'listWaiting')).items;
  assert.deepEqual([job.kind, job.person.name, job.by.name, job.trip.date, job.text], ['safety', 'host', 'rider', future, 'On the phone']);
});
test('a report cannot be tied to a trip the two did not share', async () => {
  const s = await finished();
  await s.call('submitReport', 'other', { reported_user_id: 'host', reason: 'x', blocked: false, booking_id: s.rows.Booking[0].id });
  assert.equal(s.rows.Report[0].booking_id, '');
});
test('closing a report works once, and suspending clears the rest', async () => {
  const s = setup();
  for (let i = 0; i < 3; i++) await s.call('submitReport', 'rider', { reported_user_id: 'host', reason: 'Rude', blocked: false });
  const id = s.rows.Report[0].id;
  assert.equal((await admin(s, 'closeReport', { id })).ok, true);
  assert.equal((await admin(s, 'closeReport', { id })).reason, 'done');
  assert.equal((await admin(s, 'listWaiting')).items[0].earlier.length >= 1, true);
  await admin(s, 'setSuspended', { user_id: 'host', reason: 'Rude to riders' });
  assert.deepEqual(s.rows.Report.map((r) => r.decision), ['no_action', 'suspended', 'suspended']);
  assert.equal((await admin(s, 'listWaiting')).counts.safety, 0);
  assert.deepEqual(done(s), ['Closed a report about {name}', 'Suspended {name}']);
});
test('a warned person comes back only after two more missed pickups', async () => {
  const s = setup(), p = profile(s, 'rider'), waiting = async () => (await admin(s, 'listWaiting')).counts.missed;
  p.no_show_count = 2; assert.equal(await waiting(), 0);
  p.no_show_count = 3; assert.equal(await waiting(), 1);
  assert.equal((await admin(s, 'warnMissed', { id: p.id })).ok, true);
  assert.equal((await admin(s, 'warnMissed', { id: p.id })).reason, 'done');
  assert.match(alerts(s, 'rider')[0].body, /Two more/);
  assert.equal(await waiting(), 0);
  p.no_show_count = 4; assert.equal(await waiting(), 0);
  p.no_show_count = 5; assert.equal(await waiting(), 1);
});
test('a payment problem shows both sides and ends once, telling both', async () => {
  for (const [paid, status] of [[true, 'paid'], [false, 'not_paid']]) {
    const s = await finished(), [b] = s.rows.Booking;
    await s.call('pickupAction', 'rider', { id: b.id, action: 'upi' });
    await s.call('pickupAction', 'host', { id: b.id, action: 'dispute' });
    assert.equal(s.rows.SupportTicket.length, 0);
    const [job] = (await admin(s, 'listWaiting')).items;
    assert.deepEqual([job.kind, job.amount, job.method, job.host.phone, job.passenger.phone], ['pay', 88, 'upi', '9000000000', '8000000000']);
    s.rows.Notification.length = 0;
    assert.equal((await admin(s, 'decidePayment', { id: b.id, paid })).ok, true);
    assert.equal(b.payment_status, status);
    assert.deepEqual([alerts(s, 'host').length, alerts(s, 'rider').length], [1, 1]);
    assert.equal((await admin(s, 'decidePayment', { id: b.id, paid: !paid })).reason, 'done');
    assert.equal(b.payment_status, status);
    // A decided payment no longer stops someone from deleting their account.
    assert.equal((await s.call('deleteAccount', 'rider')).ok, true);
  }
});
test('safety comes first, then money, then the longest wait', async () => {
  const s = setup();
  s.rows.SupportTicket.push({ id: 't1', user_id: 'rider', status: 'open', category: 'feedback', created_date: ago(90) }, { id: 't2', user_id: 'rider', status: 'in_progress', category: 'safety', created_date: ago(1) },
    { id: 't3', user_id: 'rider', status: 'resolved', category: 'safety', created_date: ago(1) });
  s.rows.Booking.push({ id: 'b', payment_status: 'disputed', disputed_at: ago(2), driver_id: 'host', created_by_id: 'rider', price_per_seat: 50 });
  s.rows.Report.push({ id: 'r', status: 'open', reported_user_id: 'gone', reporter_id: 'rider', created_date: ago(3), created_by_id: 'rider' });
  Object.assign(profile(s, 'rider'), { verification_status: 'pending_review', submitted_at: ago(80) });
  const { items, counts } = await admin(s, 'listWaiting');
  assert.deepEqual(items.map((j) => j.id), ['r', 't2', 'b', 't1', 'p-rider']);
  assert.equal(items[0].person, null, 'a deleted person has no name');
  assert.deepEqual(counts, { safety: 1, missed: 0, pay: 1, id: 1, help: 2 });
});
test('each role sees only its own work', async () => {
  const s = setup(), kinds = async (role) => Object.keys((await as(s, role, 'listWaiting')).counts);
  assert.deepEqual(await kinds('verifier'), ['id']);
  assert.deepEqual(await kinds('moderator'), ['id', 'help']);
  assert.deepEqual(await kinds('user'), []);
  for (const role of ['user', 'verifier', 'moderator']) {
    for (const [name, data] of [['closeReport', {}], ['warnMissed', {}], ['decidePayment', {}], ['setRole', {}], ['setRates', {}], ['sendMessage', {}], ['testMessage', {}], ['deliverMessage', {}], ['downloadData', {}], ['setAppConfig', {}], ['setSuspended', {}]])
      assert.equal((await as(s, role, name, data)).reason, 'forbidden', `${role} ${name}`);
    assert.equal(await as(s, role, 'getPerson', { user_id: 'host' }), null);
    assert.equal(await as(s, role, 'messageAudience'), null);
    assert.deepEqual((await as(s, role, 'listStaff')).items, []);
    assert.deepEqual((await as(s, role, 'listActivity', { before: null })).items, []);
    assert.equal((await as(s, role, 'countDownload', {})).rows, 0);
  }
});
test('ID photos and decisions need the second login step', async () => {
  const s = setup(), p = profile(s, 'rider'), off = (c) => { c.secondStep = false; };
  Object.assign(p, { verification_status: 'pending_review', pending_documents: { tier: 2, document: 'a.jpg', selfie: 'b.jpg', submission_id: 'x' } });
  assert.deepEqual(await as(s, 'moderator', 'idPhotos', { profile_id: p.id }, off), { links: [], secondStep: true });
  assert.equal((await as(s, 'moderator', 'idPhotos', { profile_id: p.id })).links.length, 2);
  assert.deepEqual((await as(s, 'user', 'idPhotos', { profile_id: p.id })).links, []);
  const no = { profile_id: p.id, submission_id: 'x', action: 'reject', reason: 'Blurry' };
  assert.equal((await as(s, 'moderator', 'reviewVerification', no, off)).ok, false);
  assert.equal((await as(s, 'moderator', 'reviewVerification', no)).ok, true);
  assert.deepEqual([p.verification_status, p.review_reason, done(s)], ['rejected', 'Blurry', ['Viewed {name}', 'Asked {name} for new photos']]);
});
test('opening ID photos is recorded once per look, and again for new photos', async () => {
  const s = setup(), p = profile(s, 'rider'), look = (change) => as(s, 'verifier', 'idPhotos', { profile_id: p.id }, change);
  const papers = { tier: 2, document: 'a.jpg', selfie: 'b.jpg', submission_id: 'x' };
  Object.assign(p, { verification_status: 'pending_review', submitted_at: ago(5), pending_documents: papers });
  await look(); await look();
  assert.deepEqual(s.rows.ridezy_activity.map((a) => [a.actor_id, a.subject_id, a.action, a.detail]), [['other', 'rider', 'Viewed {name}', 'ID photos']]);
  s.rows.ridezy_activity[0].at = ago(1);
  await look();
  assert.equal(done(s).length, 2);
  p.submitted_at = new Date(Date.now() + 1000).toISOString();
  await look();
  assert.equal(done(s).length, 3);
  s.rows.ridezy_activity.length = 0;
  await assert.rejects(look((c) => { c.log = async () => { throw Error('down'); }; }), /down/);
});
test('photos that are turned down are deleted, but never ones an approval rests on', async () => {
  const s = setup(), p = profile(s, 'rider');
  const reject = (change) => as(s, 'verifier', 'reviewVerification', { profile_id: p.id, submission_id: 'x', action: 'reject', reason: 'Blurry' }, change);
  const send = (docs) => Object.assign(p, { verification_status: 'pending_review', pending_documents: { submission_id: 'x', ...docs } });
  p.person_documents = { tier: 2, document: 'id.jpg', selfie: 'me.jpg' };
  send({ tier: 3, licence: 'id.jpg', rc: 'rc.jpg' });
  assert.equal((await reject()).ok, true);
  assert.deepEqual([s.removed, p.rejected_files], [['rc.jpg'], null]);
  // Storage is down: the decision stands and the list is kept, so sending new photos tries again.
  send({ tier: 2, document: 'c.jpg', selfie: 'd.jpg' });
  const files = s.as('rider').client.storage.from();
  assert.equal((await reject((c) => { c.client.storage.from = () => ({ ...files, remove: async () => ({ error: Error('down') }) }); })).ok, true);
  assert.deepEqual([p.pending_documents, p.rejected_files], [null, ['c.jpg', 'd.jpg']]);
  await assert.rejects(s.call('submitDocuments', 'rider', { tier: 2, kind: 'Passport', document: 'x', selfie: 'y' }), /Invalid upload/);
  assert.deepEqual([s.removed, p.rejected_files], [['rc.jpg', 'c.jpg', 'd.jpg'], null]);
});
test('reports need a real person and stop at ten a day, but a block always works', async () => {
  const s = setup(), send = (who, x) => s.call('submitReport', 'rider', { reported_user_id: who, reason: 'Rude', blocked: false, ...x });
  assert.equal((await send('nobody')).reason, 'missing');
  assert.equal((await send('rider')).reason, 'missing');
  assert.equal(s.rows.Report.length, 0);
  for (let i = 0; i < 10; i++) assert.equal((await send('host')).ok, true);
  assert.equal((await send('host')).reason, 'limit');
  assert.deepEqual(await send('host', { blocked: true }), { ok: true, sent: false });
  assert.deepEqual([s.rows.Report.length, s.rows.Report.at(-1).status, s.rows.Report.at(-1).blocked], [11, 'none', true]);
  assert.equal((await s.call('submitReport', 'other', { reported_user_id: 'host', reason: 'x', blocked: false })).sent, true);
});
test('help messages stop at ten a day', async () => {
  const s = setup(), ask = () => s.call('createSupportTicket', 'rider', { category: 'payment', subject: 'Help', description: 'x' });
  for (let i = 0; i < 10; i++) assert.equal((await ask()).ok, true);
  assert.equal((await ask()).reason, 'limit');
  assert.equal(s.rows.SupportTicket.length, 10);
});
test('a help reply is sent, saved and closes only when asked', async () => {
  const s = setup();
  s.rows.SupportTicket.push({ id: 't', user_id: 'rider', subject: 'Help', status: 'open' });
  assert.equal((await as(s, 'verifier', 'replySupportTicket', { ticket_id: 't', reply: 'Hi', close: true })).ok, false);
  await as(s, 'moderator', 'replySupportTicket', { ticket_id: 't', reply: 'Try again now', close: false });
  assert.deepEqual([s.rows.SupportTicket[0].status, alerts(s, 'rider')[0].body], ['in_progress', 'Try again now']);
  await as(s, 'moderator', 'replySupportTicket', { ticket_id: 't', reply: 'Fixed', close: true });
  assert.equal(s.rows.SupportTicket[0].status, 'resolved');
});

const NEW = { category:"Metro", Car: { min: 4, initial: 6, max: 8 }, Bike: { min: 2, initial: 3, max: 4 } };
test('price rules: steps, order and an upper limit', () => {
  const car = (Car) => ratesProblem({ ...NEW, Car });
  assert.equal(ratesProblem(NEW), '');
  assert.match(car({ min: 4.2, initial: 6, max: 8 }), /25 paise/);
  assert.match(car({ min: 0, initial: 6, max: 8 }), /25 paise/);
  assert.match(car({ min: NaN, initial: 6, max: 8 }), /25 paise/);
  assert.match(car({ min: 7, initial: 6, max: 8 }), /between/);
  assert.match(car({ min: 7, initial: 8, max: 80 }), /₹50/);
  assert.deepEqual(ratesDiff(RATES, withRates(NEW)), [['Car, lowest', '₹3.50 to ₹4.00'], ['Car, suggested', '₹4.50 to ₹6.00'], ['Car, highest', '₹5.50 to ₹8.00']]);
});
test('new prices apply to new rides only and are recorded', async () => {
  const s = setup();
  assert.match((await admin(s, 'setRates', { ...NEW, Car: { min: 9, initial: 6, max: 8 } })).reason, /between/);
  await admin(s, 'setRates', NEW);
  await admin(s, 'setRates', NEW);
  assert.deepEqual([s.rows.AppConfig.length, done(s).length], [1, 3]);
  Object.assign(s.rows.Ride[0], { start_lat:17.44,start_lng:78.35,end_lat:17.41,end_lng:78.45,rate_per_km: 3.5, price_per_seat: 42 });
  const res = await s.call('createReturnRide', 'host', { ride_id: 'ride' });
  assert.ok(res.ok, res.reason);
  const back = s.rows.Ride.at(-1);
  assert.deepEqual([back.rate_per_km, back.price_per_seat, back.minimum_fare, s.rows.Ride[0].price_per_seat], [6, 72, 48, 42]);
});

const DATES = { what: 'people', from: '2026-12-01', to: '2026-12-27' };
const exporting = (s, rows = 1) => (c) => { c.client.rpc = async (name, args) => { (s.sql ??= []).push([name, args.p_private]);
  return { data: name === 'ridezy_export_count' ? rows : [{ name: 'Asha' }] }; }; };
test('phones and emails need a reason and the second step, and every download is recorded', async () => {
  const s = setup(), get = (x, change = exporting(s)) => admin(s, 'downloadData', { ...DATES, private: false, reason: '', ...x }, change);
  assert.equal((await get({ private: true })).reason, 'why');
  assert.equal((await get({ private: true, reason: 'Police request' }, (c) => { exporting(s)(c); c.secondStep = false; })).reason, 'second_step');
  assert.equal((await get({}, exporting(s, 20001))).reason, 'too_many');
  assert.deepEqual([s.rows.ridezy_activity, s.sql.some(([name]) => name === 'ridezy_export')], [undefined, false]);
  const plain = await get({});
  assert.match(plain.csv, /^\uFEFFName,Joined/);
  assert.ok(!plain.csv.includes('Phone,'));
  assert.ok((await get({ private: true, reason: 'Police request' })).csv.includes('Phone,Email'));
  assert.match(s.rows.ridezy_activity[1].detail, /with phones and emails: Police request/);
  const failing = await get({}, (c) => { exporting(s)(c); c.log = async () => { throw Error('down'); }; }).catch((e) => e.message);
  assert.equal(failing, 'down');
});
test('a cell can never run as a formula or break its row', () => {
  const csv = toCsv([{ name: '=HYPERLINK("x")', joined: '2026-12-01', rating: -1, phone_checked: true }, { name: 'Rao, "Asha"\nK' }], columnsOf('people', false)).split('\r\n');
  assert.ok(csv[1].startsWith('"\'=HYPERLINK(""x"")",2026-12-01,'));
  assert.ok(csv[1].includes(',-1,'));
  assert.ok(csv[2].startsWith('"Rao, ""Asha""\nK"'));
});

test('emails go out in batches, a failed one is freed, and repeats are harmless', async (t) => {
  process.env.RESEND_API_KEY = 'k'; process.env.RIDEZY_EMAIL_FROM = 'a@b.c';
  t.after(() => { delete process.env.RESEND_API_KEY; delete process.env.RIDEZY_EMAIL_FROM; });
  const s = setup(), id = '00000000-0000-4000-8000-000000000001', sent = [];
  s.rows.ridezy_messages = [{ id, title: 'Metro', body: 'Delays' }];
  const batches = s.rows.ridezy_message_batches = [0, 1].map((batch) => ({ message_id: id, batch, sent_at: null, claimed_at: null }));
  const context = (c) => { c.client.rpc = async () => { const b = batches.find((x) => !x.sent_at && !x.claimed_at); if (!b) return { data: null };
    b.claimed_at = 'now'; return { data: { batch: b.batch, emails: [`p${b.batch}@x.in`] } }; }; };
  let status = 500;
  t.mock.method(globalThis, 'fetch', async (url, req) => { sent.push([req.headers['Idempotency-Key'], JSON.parse(req.body)[0].to[0]]); return { ok: status === 200, status }; });
  await assert.rejects(admin(s, 'deliverMessage', { id }, context));
  assert.deepEqual(batches.map((b) => b.claimed_at), [null, null]);
  status = 409;
  assert.deepEqual(await admin(s, 'deliverMessage', { id }, context), { ok: true, left: 0 });
  assert.deepEqual(sent, [[`${id}-0`, 'p0@x.in'], [`${id}-0`, 'p0@x.in'], [`${id}-1`, 'p1@x.in']]);
});
test('activity and history fill in names, also for people who left', async () => {
  const s = setup();
  await admin(s, 'setSuspended', { user_id: 'host', reason: 'Unsafe driving' });
  s.rows.ridezy_activity.push({ id: 9999, at: ago(0), actor_id: 'gone', subject_id: null, action: 'Approved {name}', detail: 'Photo ID' });
  const { items } = await admin(s, 'listActivity', { before: null });
  assert.deepEqual(items.map((a) => [a.text, a.by]), [['Approved someone who left', 'Someone who left'], ['Suspended host', 'other']]);
  const person = await admin(s, 'getPerson', { user_id: 'host' });
  assert.deepEqual([person.history[0].text, person.history[0].detail, person.suspended_reason], ['Suspended by other', 'Unsafe driving', 'Unsafe driving']);
});
