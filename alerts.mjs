// Digest emails: new movies on the list, and favorites no longer listed as free.
// Public logs: never print addresses or names.
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';
const { SUPABASE_URL, SUPABASE_SECRET_KEY, GMAIL_USER, GMAIL_APP_PASSWORD, TMDB_KEY, TEST_ONLY } = process.env;
const test = TEST_ONLY === 'true';
const APPS = /^(pluto tv|tubi( tv)?|(the )?roku channel|youtube free)$|fandango.*free/i;

const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const saved = ok(await db.from('email_state').select('data').eq('id', 'alerts').maybeSingle())?.data;
const state = { gone: saved?.gone || [], sent: saved?.sent || [], last: saved?.last || '' };
const gone = new Set(state.gone), emailed = new Set(state.sent);
const day = offset => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const today = day(0), since = state.last || day(-2);

// Movies added since the last email that have not been sent yet
const fresh = new Map();
for (const m of Object.values(JSON.parse(readFileSync('movies.json', 'utf8')).db).flat()) {
  const key = `${m.title}|${m.year}`;
  if (m.addedAt >= since && !emailed.has(key)) fresh.set(key, `${m.title} (${m.year}) on ${(m.sources || [m]).map(s => s.service).join(', ')}`);
}
const news = [...fresh.values()];

// null = could not check, so say nothing
const checked = new Map();
async function check(id) {
  if (!checked.has(id)) {
    try {
      const res = await fetch(`https://api.themoviedb.org/3/movie/${id}?append_to_response=watch/providers&api_key=${TMDB_KEY}`);
      if (!res.ok) throw new Error();
      const d = await res.json();
      const us = d['watch/providers'].results.US || {};
      checked.set(id, { title: d.title, free: [...(us.free || []), ...(us.ads || [])].some(p => APPS.test(p.provider_name)) });
    } catch { checked.set(id, null); }
  }
  return checked.get(id);
}

const people = [];
for (let page = 1; ; page++) {
  const { users } = ok(await db.auth.admin.listUsers({ page, perPage: 200 }));
  people.push(...users.filter(u => u.user_metadata?.email_opt_in));
  if (users.length < 200) break;
}

const mail = nodemailer.createTransport({ service: 'gmail', auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD } });
const send = (to, parts) => mail.sendMail({
  from: `FreeMovie Portal <${GMAIL_USER}>`, to, subject: 'Your FreeMovie Portal update',
  text: `${parts.join('\n\n')}\n\nhttps://freemovies.podu.dev\nTo stop these emails, sign in and untick "Email me updates", or reply to this message.`
});
const newsText = news.length ? `New on our free list:\n${news.slice(0, 15).map(n => `- ${n}`).join('\n')}` : '';

if (test) {
  await mail.verify();
  await send(GMAIL_USER, ['Test: your alerts are connected.', newsText || 'No new movies to report yet.']);
  console.log(`Test sent. ${people.length} people have updates turned on.`);
} else {
  let sent = 0, failed = 0;
  for (const p of people) {
    const lost = [], keys = [];
    for (const f of ok(await db.from('favorites').select('movie_key,movie').eq('user_id', p.id))) {
      const id = /themoviedb\.org\/movie\/(\d+)/.exec(f.movie?.watchUrl || '')?.[1];
      const info = id && await check(id);
      if (!info) continue;
      const key = `${p.id}|${f.movie_key}`;
      if (info.free) gone.delete(key);
      else if (!gone.has(key)) { lost.push(info.title); keys.push(key); }
    }
    const parts = [];
    if (lost.length) parts.push(`No longer listed as free on your apps:\n${lost.map(t => `- ${t}`).join('\n')}`);
    if (newsText) parts.push(newsText);
    if (!parts.length) continue;
    try { await send(p.email, parts); keys.forEach(k => gone.add(k)); sent++; }
    catch { failed++; }
  }
  if (sent || !failed) fresh.forEach((_, key) => emailed.add(key));
  ok(await db.from('email_state').upsert({ id: 'alerts', data: { gone: [...gone], sent: [...emailed].slice(-1000), last: sent || !failed ? today : state.last } }));
  console.log(`Sent ${sent}, failed ${failed}`);
}
