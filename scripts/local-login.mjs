/* global Buffer, URL, console */
// Email code login for development without a Supabase account. start-dev.mjs adds it to
// the dev server when no Supabase project is set or RIDEZY_TEST_LOGIN is true, so it never runs in a build.
// Codes go to a throwaway Ethereal inbox, which shows emails but never delivers them.
// It stores no rides: pages open empty, and everything is forgotten when you stop it.
import { randomInt, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import nodemailer from 'nodemailer';

const HOUR = 3600;
const CODE_MINUTES = 10;
export const LOCAL_PATH = '/local-supabase';

// The inbox is made on the first code, so the app still starts when offline.
let mail;
const mailer = () => mail ??= nodemailer.createTestAccount()
  .then(inbox => nodemailer.createTransport({ ...inbox.smtp, auth: { user: inbox.user, pass: inbox.pass } }))
  .catch(error => { mail = undefined; throw error; });
const template = await readFile(new URL('../supabase/templates/code.html', import.meta.url), 'utf8');

const users = new Map(), codes = new Map(), sessions = new Map();
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');

function userFor(email) {
  if (!users.has(email)) {
    const now = new Date().toISOString();
    users.set(email, { id: randomUUID(), aud: 'authenticated', role: 'authenticated', email, email_confirmed_at: now,
      created_at: now, updated_at: now, app_metadata: { provider: 'email' }, user_metadata: {}, identities: [], factors: [] });
  }
  return users.get(email);
}

function sessionFor(user) {
  const now = Math.floor(Date.now() / 1000);
  const access_token = [encode({ alg: 'none', typ: 'JWT' }), encode({ sub: user.id, email: user.email, role: 'authenticated',
    aal: 'aal1', amr: [{ method: 'otp', timestamp: now }], session_id: randomUUID(), iat: now, exp: now + HOUR }), encode('local')].join('.');
  const refresh_token = randomUUID();
  sessions.set(access_token, user);
  sessions.set(refresh_token, user);
  return { access_token, refresh_token, token_type: 'bearer', expires_in: HOUR, expires_at: now + HOUR, user };
}

const expired = [403, { code: 'otp_expired', error_code: 'otp_expired', msg: 'Token has expired or is invalid' }];

async function auth(path, search, body, token) {
  if (path === 'otp') {
    const code = String(randomInt(100000, 1000000));
    const sent = await (await mailer()).sendMail({ from: 'Ridezy <login@ridezy.example>', to: body.email,
      subject: code + ' is your Ridezy code', html: template.replaceAll('{{ .Token }}', code) });
    codes.set(body.email, { code, until: Date.now() + CODE_MINUTES * 60_000 });
    console.log('\n  Code for ' + body.email + ': ' + code + '\n  See the email: ' + nodemailer.getTestMessageUrl(sent) + '\n');
    return [200, {}];
  }
  if (path === 'verify') {
    const saved = codes.get(body.email);
    if (!saved || saved.code !== body.token || saved.until < Date.now()) return expired;
    codes.delete(body.email);
    return [200, sessionFor(userFor(body.email))];
  }
  if (path === 'token' && search.get('grant_type') === 'refresh_token') {
    const user = sessions.get(body.refresh_token);
    return user ? [200, sessionFor(user)] : [400, { error_code: 'refresh_token_not_found', msg: 'Log in again' }];
  }
  if (path === 'logout') { sessions.delete(token); return [204]; }
  if (path === 'user') {
    const user = sessions.get(token);
    return user ? [200, user] : [403, { error_code: 'bad_jwt', msg: 'Log in again' }];
  }
  return [404, { msg: 'Not part of the test login' }];
}

// Enough of the database for pages to open: the signed-in user, and nothing else.
function rest(table, method, search, body, single) {
  if (method === 'POST') {
    const now = new Date().toISOString();
    return [201, { id: randomUUID(), created_date: now, updated_date: now, ...(Array.isArray(body) ? body[0] : body) }];
  }
  const id = search.get('id')?.replace(/^eq\./, '');
  const user = method === 'GET' && table === 'ridezy_users' && [...users.values()].find(u => u.id === id);
  const rows = user ? [{ id: user.id, email: user.email, full_name: null, role: 'user' }] : [];
  if (!single) return [200, rows];
  return rows.length ? [200, rows[0]] : [406, { code: 'PGRST116', details: 'The result contains 0 rows', message: 'No row' }];
}

async function answer(request, response) {
  const send = (status, value) => {
    response.writeHead(status, { 'Content-Type': 'application/json', 'Content-Range': '*/0' });
    response.end(value === undefined || request.method === 'HEAD' ? undefined : JSON.stringify(value));
  };
  try {
    let text = '';
    for await (const chunk of request) text += chunk;
    const body = text ? JSON.parse(text) : {};
    const url = new URL(request.url, 'http://localhost');
    const [, area, , path] = url.pathname.split('/');
    const token = request.headers.authorization?.replace(/^Bearer /, '');
    const single = request.headers.accept?.includes('vnd.pgrst.object');
    send(...(area === 'auth' ? await auth(path, url.searchParams, body, token)
      : area === 'rest' ? rest(path, request.method, url.searchParams, body, single) : [404, { message: 'Not part of the test login' }]));
  } catch (error) {
    console.error('Test login error:', error.message);
    send(500, { msg: 'Test login error' });
  }
}

export const localLogin = () => ({
  name: 'ridezy-local-login',
  apply: 'serve',
  configureServer(server) { server.middlewares.use(LOCAL_PATH, answer); },
});
