import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const app = express();
const PORT = process.env.PORT || 3000;
const URL = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APP_URL = (process.env.APP_URL || 'https://hours-yvm9.onrender.com').replace(/\/+$/, '');

if (!URL || !ANON || !SERVICE) throw new Error('Missing Supabase environment variables');

const admin = createClient(URL, SERVICE, { auth: { autoRefreshToken: false, persistSession: false } });
const auth = createClient(URL, ANON, { auth: { autoRefreshToken: false, persistSession: false } });

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '500kb' }));
app.use(cookieParser());

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false
});

function setSession(res, session) {
  res.cookie('hours_access', session.access_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: (session.expires_in || 3600) * 1000,
    path: '/'
  });
  res.cookie('hours_refresh', session.refresh_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 90 * 24 * 3600 * 1000,
    path: '/'
  });
}

function clearSession(res) {
  res.clearCookie('hours_access', { path: '/' });
  res.clearCookie('hours_refresh', { path: '/' });
}

function setGuestCookie(res, id) {
  res.cookie('hours_guest', id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 365 * 24 * 3600 * 1000,
    path: '/'
  });
}

function clearGuestCookie(res) {
  res.clearCookie('hours_guest', { path: '/' });
}

function newGuestId() {
  return crypto.randomUUID();
}

const VALID_THEMES = new Set([
  'system', 'light', 'dark', 'paper', 'midnight', 'amoled', 'graphite',
  'terminal', 'matrix', 'typewriter', 'newspaper', 'brutalist',
  'cyberpunk', 'frost', 'deep-blue'
]);

const DEFAULT_TIMED_THEMES = [
  { start: '00:00', end: '05:59', theme: 'dark' },
  { start: '06:00', end: '17:59', theme: 'light' },
  { start: '18:00', end: '23:59', theme: 'dark' }
];

function sanitizeTimedThemes(arr) {
  if (!Array.isArray(arr) || !arr.length) return JSON.parse(JSON.stringify(DEFAULT_TIMED_THEMES));
  const cleaned = arr
    .filter(x => x && typeof x.start === 'string' && typeof x.end === 'string')
    .slice(0, 24)
    .map(x => ({
      start: /^\d{2}:\d{2}$/.test(x.start) ? x.start : '00:00',
      end: /^\d{2}:\d{2}$/.test(x.end) ? x.end : '23:59',
      theme: VALID_THEMES.has(x.theme) ? x.theme : 'dark'
    }));
  return cleaned.length ? cleaned : JSON.parse(JSON.stringify(DEFAULT_TIMED_THEMES));
}

function defaultState() {
  return {
    pursuits: [],
    entries: [],
    active: null,
    braindump: '',
    goalViewMode: 'custom',
    themeMode: 'fixed',
    theme: 'system',
    timedThemes: JSON.parse(JSON.stringify(DEFAULT_TIMED_THEMES)),
    wishfulDefault: 8,
    pursuitSort: 'custom',
    timeZone: '',
    timeFormat: '12h',
    weekendMode: false,
    dateFormat: 'windows-short',
    shortDateFormat: 'MMM d, yyyy',
    longDateFormat: 'dddd - MMMM d, yyyy',
    shortTimeFormat: 'HH:mm',
    longTimeFormat: 'HH:mm:ss',
    amSymbol: 'AM',
    pmSymbol: 'PM',
    titleCaseTasks: false,
    titleCaseMode: 'none',
    quitLogs: []
  };
}

function sanitizeState(s) {
  if (!s || typeof s !== 'object') throw new Error('bad state');
  const rawTheme = String(s.theme || 'system');
  const theme = VALID_THEMES.has(rawTheme) ? rawTheme : 'system';
  const themeMode = s.themeMode === 'timed' ? 'timed' : 'fixed';
  const goalViewMode = ['custom', 'reasonable', 'az', 'za'].includes(s.goalViewMode) ? s.goalViewMode : 'custom';
  const titleCaseMode = ['none', 'without-prep', 'with-prep'].includes(s.titleCaseMode)
    ? s.titleCaseMode
    : (s.titleCaseTasks ? 'without-prep' : 'none');

  return {
    pursuits: Array.isArray(s.pursuits) ? JSON.parse(JSON.stringify(s.pursuits)) : [],
    entries: Array.isArray(s.entries) ? JSON.parse(JSON.stringify(s.entries)) : [],
    active: s.active || null,
    braindump: typeof s.braindump === 'string' ? s.braindump.slice(0, 50000) : '',
    goalViewMode,
    themeMode,
    theme,
    timedThemes: sanitizeTimedThemes(s.timedThemes),
    wishfulDefault: Number(s.wishfulDefault || 0),
    pursuitSort: ['custom', 'az', 'za'].includes(s.pursuitSort) ? s.pursuitSort : 'custom',
    timeZone: typeof s.timeZone === 'string' ? s.timeZone.slice(0, 80) : '',
    timeFormat: s.timeFormat === '24h' ? '24h' : '12h',
    weekendMode: !!s.weekendMode,
    dateFormat: ['windows-short', 'dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd', 'dddd, d MMMM yyyy'].includes(s.dateFormat) ? s.dateFormat : 'windows-short',
    shortDateFormat: typeof s.shortDateFormat === 'string' && s.shortDateFormat.length <= 40 ? s.shortDateFormat : 'MMM d, yyyy',
    longDateFormat: typeof s.longDateFormat === 'string' && s.longDateFormat.length <= 60 ? s.longDateFormat : 'dddd - MMMM d, yyyy',
    shortTimeFormat: typeof s.shortTimeFormat === 'string' && s.shortTimeFormat.length <= 30 ? s.shortTimeFormat : 'HH:mm',
    longTimeFormat: typeof s.longTimeFormat === 'string' && s.longTimeFormat.length <= 30 ? s.longTimeFormat : 'HH:mm:ss',
    amSymbol: typeof s.amSymbol === 'string' && s.amSymbol.length <= 10 ? s.amSymbol : 'AM',
    pmSymbol: typeof s.pmSymbol === 'string' && s.pmSymbol.length <= 10 ? s.pmSymbol : 'PM',
    titleCaseTasks: titleCaseMode !== 'none',
    titleCaseMode,
    quitLogs: Array.isArray(s.quitLogs) ? JSON.parse(JSON.stringify(s.quitLogs)).slice(-200) : []
  };
}

function hasData(s) {
  return !!(s && ((s.pursuits?.length || 0) || (s.entries?.length || 0) || (s.braindump && s.braindump.trim())));
}

async function emailHasAccount(email) {
  try {
    let page = 1;
    while (page <= 10) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      if (error || !data?.users?.length) return false;
      if (data.users.some(u => (u.email || '').toLowerCase() === email)) return true;
      if (data.users.length < 200) return false;
      page++;
    }
    return false;
  } catch {
    return true; // fail open if admin list unavailable
  }
}

async function readAccountState(userId) {
  const { data, error } = await admin.from('user_state').select('state').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data?.state ? sanitizeState(data.state) : defaultState();
}

async function readGuestState(guestId) {
  const { data, error } = await admin.from('guest_state').select('state').eq('guest_id', guestId).maybeSingle();
  if (error) throw error;
  return data?.state ? sanitizeState(data.state) : defaultState();
}

async function writeAccountState(userId, state) {
  const { error } = await admin.from('user_state').upsert({
    user_id: userId,
    state: sanitizeState(state),
    updated_at: new Date().toISOString()
  }, { onConflict: 'user_id' });
  if (error) throw error;
}

async function writeGuestState(guestId, state) {
  const { error } = await admin.from('guest_state').upsert({
    guest_id: guestId,
    state: sanitizeState(state),
    updated_at: new Date().toISOString()
  }, { onConflict: 'guest_id' });
  if (error) throw error;
}

async function getUser(req, res, next) {
  const token = req.cookies.hours_access;
  let data = null;
  let error = null;

  if (token) {
    const resUser = await auth.auth.getUser(token);
    data = resUser.data;
    error = resUser.error;
  }

  if (!token || error || !data?.user) {
    const refresh = req.cookies.hours_refresh;
    if (!refresh) return res.status(401).json({ error: 'unauthenticated' });
    const r = await auth.auth.refreshSession({ refresh_token: refresh });
    if (r.error || !r.data.session) {
      clearSession(res);
      return res.status(401).json({ error: 'unauthenticated' });
    }
    setSession(res, r.data.session);
    const refreshed = await auth.auth.getUser(r.data.session.access_token);
    if (refreshed.error || !refreshed.data.user) {
      clearSession(res);
      return res.status(401).json({ error: 'unauthenticated' });
    }
    data = refreshed.data;
  }

  req.user = data.user;
  next();
}

async function getGuest(req, res, next) {
  try {
    let id = req.cookies.hours_guest;
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
      if (req.query.create !== '1') return res.status(401).json({ error: 'no guest session' });
      id = newGuestId();
      setGuestCookie(res, id);
    }
    req.guestId = id;
    next();
  } catch {
    res.status(500).json({ error: 'guest unavailable' });
  }
}

async function getIdentity(req, res, next) {
  if (req.cookies.hours_access || req.cookies.hours_refresh) {
    return getUser(req, res, next);
  }
  return getGuest(req, res, next);
}

async function mergeGuestIntoAccount(userId, guestId) {
  if (!guestId) return;
  const guest = await readGuestState(guestId);
  if (!hasData(guest)) return;

  const account = await readAccountState(userId);
  if (!hasData(account)) {
    await writeAccountState(userId, guest);
  } else {
    const merged = JSON.parse(JSON.stringify(account));
    const pursuitsById = new Map((merged.pursuits || []).map(p => [p.id, p]));
    for (const p of guest.pursuits || []) {
      if (!pursuitsById.has(p.id)) merged.pursuits.push(p);
    }
    const entryIds = new Set((merged.entries || []).map(e => e.id));
    for (const e of guest.entries || []) {
      if (!entryIds.has(e.id)) merged.entries.push(e);
    }
    if (guest.braindump && guest.braindump.trim()) {
      merged.braindump = merged.braindump && merged.braindump.trim()
        ? `${merged.braindump.trim()}\n\n---\n\n${guest.braindump.trim()}`
        : guest.braindump;
    }
    merged.goalViewMode = account.goalViewMode || guest.goalViewMode || 'custom';
    merged.themeMode = account.themeMode || guest.themeMode || 'fixed';
    merged.theme = account.theme || guest.theme || 'system';
    merged.timedThemes = account.timedThemes || guest.timedThemes || DEFAULT_TIMED_THEMES;
    merged.wishfulDefault = account.wishfulDefault || guest.wishfulDefault || 8;
    merged.pursuitSort = account.pursuitSort || guest.pursuitSort || 'custom';
    merged.timeZone = account.timeZone || guest.timeZone || '';
    merged.timeFormat = account.timeFormat || guest.timeFormat || '12h';
    merged.weekendMode = account.weekendMode ?? guest.weekendMode ?? false;
    merged.dateFormat = account.dateFormat || guest.dateFormat || 'windows-short';
    merged.shortDateFormat = account.shortDateFormat || guest.shortDateFormat || 'MMM d, yyyy';
    merged.longDateFormat = account.longDateFormat || guest.longDateFormat || 'dddd - MMMM d, yyyy';
    merged.shortTimeFormat = account.shortTimeFormat || guest.shortTimeFormat || 'HH:mm';
    merged.longTimeFormat = account.longTimeFormat || guest.longTimeFormat || 'HH:mm:ss';
    merged.amSymbol = account.amSymbol || guest.amSymbol || 'AM';
    merged.pmSymbol = account.pmSymbol || guest.pmSymbol || 'PM';
    merged.titleCaseMode = account.titleCaseMode || guest.titleCaseMode || 'none';
    merged.titleCaseTasks = merged.titleCaseMode !== 'none';
    await writeAccountState(userId, merged);
  }

  await admin.from('guest_state').delete().eq('guest_id', guestId);
}

app.get('/landing.html', (req, res) => res.redirect(301, '/login.html'));

app.post('/api/auth/register/send-otp', authLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'invalid email' });
  if (password.length < 8) return res.status(400).json({ error: 'password must be at least 8 characters' });

  const r = await auth.auth.signUp({ email, password });
  if (r.error) return res.status(400).json({ error: r.error.message });
  res.json({ ok: true });
});

app.post('/api/auth/register/verify-otp', authLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const token = String(req.body.token || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6,8}$/.test(token)) {
    return res.status(400).json({ error: 'invalid registration details' });
  }

  const r = await auth.auth.verifyOtp({ email, token, type: 'signup' });
  if (r.error || !r.data.user) return res.status(401).json({ error: r.error?.message || 'invalid code' });

  try { await mergeGuestIntoAccount(r.data.user.id, req.cookies.hours_guest); } catch { return res.status(500).json({ error: 'could not sync guest data' }); }
  clearSession(res);
  clearGuestCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/send-otp', authLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'invalid email' });
  const r = await auth.auth.signInWithOtp({ email });
  if (r.error) return res.status(400).json({ error: r.error.message });
  res.json({ ok: true });
});

app.post('/api/auth/verify-otp', authLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const token = String(req.body.token || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6,8}$/.test(token)) {
    return res.status(400).json({ error: 'invalid OTP details' });
  }
  const r = await auth.auth.verifyOtp({ email, token, type: 'email' });
  if (r.error || !r.data.session || !r.data.user) {
    return res.status(401).json({ error: r.error?.message || 'invalid code' });
  }
  try { await mergeGuestIntoAccount(r.data.user.id, req.cookies.hours_guest); } catch {}
  setSession(res, r.data.session);
  clearGuestCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/password', authLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });

  const exists = await emailHasAccount(email);
  if (!exists) return res.status(404).json({ error: 'This email has no account with us.' });

  const r = await auth.auth.signInWithPassword({ email, password });
  if (r.error || !r.data.session) return res.status(401).json({ error: r.error?.message || 'invalid credentials' });
  try { await mergeGuestIntoAccount(r.data.user.id, req.cookies.hours_guest); } catch {}
  setSession(res, r.data.session);
  clearGuestCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/change-email', authLimiter, getUser, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'invalid email' });
  if (email === (req.user.email || '').toLowerCase()) return res.status(400).json({ error: 'that is already your email' });
  const r = await admin.auth.admin.updateUserById(req.user.id, { email, email_confirm: true });
  if (r.error) return res.status(400).json({ error: r.error.message });
  res.json({ ok: true, email });
});

app.post('/api/auth/reset-password', authLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!email) return res.status(400).json({ error: 'email required' });

  const exists = await emailHasAccount(email);
  if (!exists) return res.status(404).json({ error: 'This email has no account with us.' });

  const r = await auth.auth.resetPasswordForEmail(email, { redirectTo: `${APP_URL}/login.html` });
  if (r.error) return res.status(400).json({ error: r.error.message });
  res.json({ ok: true });
});

app.post('/api/auth/reset-password/complete', async (req, res) => {
  const accessToken = String(req.body.access_token || '');
  const password = String(req.body.password || '');
  if (!accessToken || password.length < 8) return res.status(400).json({ error: 'invalid password reset' });
  const { data, error } = await auth.auth.getUser(accessToken);
  if (error || !data.user) return res.status(401).json({ error: 'invalid reset session' });
  const r = await admin.auth.admin.updateUserById(data.user.id, { password });
  if (r.error) return res.status(400).json({ error: r.error.message });
  res.json({ ok: true });
});

app.post('/api/auth/set-password', getUser, async (req, res) => {
  const password = String(req.body.password || '');
  if (password.length < 8) return res.status(400).json({ error: 'password must be at least 8 characters' });
  const r = await admin.auth.admin.updateUserById(req.user.id, { password });
  if (r.error) return res.status(400).json({ error: r.error.message });
  res.json({ ok: true });
});

app.delete('/api/auth/delete-account', getUser, async (req, res) => {
  const userId = req.user.id;
  try {
    await admin.from('user_state').delete().eq('user_id', userId);
    await admin.auth.admin.deleteUser(userId);
    clearSession(res);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'account deletion failed' });
  }
});

app.post('/api/auth/signout', getUser, async (req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', getUser, (req, res) => {
  res.json({ user: { id: req.user.id, email: req.user.email } });
});

app.get('/api/guest', getGuest, async (req, res) => {
  try {
    res.json({ guest: true, state: await readGuestState(req.guestId) });
  } catch {
    res.status(500).json({ error: 'guest state unavailable' });
  }
});

app.get('/api/time', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ now: Date.now(), iso: new Date().toISOString() });
});

app.get('/api/state', getIdentity, async (req, res) => {
  try {
    const state = req.user ? await readAccountState(req.user.id) : await readGuestState(req.guestId);
    res.json(state);
  } catch {
    res.status(500).json({ error: 'state read failed' });
  }
});

app.put('/api/state', getIdentity, async (req, res) => {
  try {
    const state = sanitizeState(req.body);
    if (req.user) {
      await writeAccountState(req.user.id, state);
    } else {
      await writeGuestState(req.guestId, state);
    }
    res.json({ ok: true });
  } catch {
    res.status(400).json({ error: 'invalid state' });
  }
});

app.delete('/api/guest', getGuest, async (req, res) => {
  try {
    await admin.from('guest_state').delete().eq('guest_id', req.guestId);
    clearGuestCookie(res);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'guest deletion failed' });
  }
});

const sse = new Map();

app.get('/api/events', getIdentity, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  const key = req.user ? `u:${req.user.id}` : `g:${req.guestId}`;
  if (!sse.has(key)) sse.set(key, new Set());
  sse.get(key).add(res);
  res.write('event: ready\ndata: {}\n\n');
  req.on('close', () => {
    sse.get(key)?.delete(res);
    if (!sse.get(key)?.size) sse.delete(key);
  });
});

admin.channel('hours-server-state').on('postgres_changes', { event: '*', schema: 'public', table: 'user_state' }, payload => {
  const uid = payload.new?.user_id || payload.old?.user_id;
  if (!uid) return;
  for (const res of sse.get(`u:${uid}`) || []) {
    res.write(`event: state\ndata: ${JSON.stringify({ updated_at: payload.new?.updated_at || null })}\n\n`);
  }
}).subscribe();

app.use(express.static('public', { index: 'index.html', extensions: ['html'], setHeaders(res) { res.setHeader('Cache-Control', 'no-cache'); } }));
app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found' }));
app.use((err, req, res, next) => {
  console.error(err);
  if (req.path.startsWith('/api')) return res.status(500).json({ error: err.message || 'server error' });
  next(err);
});

app.use((req, res) => res.sendFile(process.cwd() + '/public/index.html'));

app.listen(PORT, () => console.log(`HOURS online on :${PORT}`));
