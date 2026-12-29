// Sends one message to people who ticked "Email me updates". Addresses are never logged.
import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';
const { SUPABASE_URL, SUPABASE_SECRET_KEY, GMAIL_USER, GMAIL_APP_PASSWORD, SUBJECT, MESSAGE, TEST_ONLY } = process.env;

const mail = nodemailer.createTransport({ service: 'gmail', auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD } });
let people = [{ email: GMAIL_USER, user_metadata: { first_name: 'there' } }];
if (TEST_ONLY !== 'true') {
  const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  people = [];
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    people.push(...data.users.filter(u => u.user_metadata?.email_opt_in));
    if (data.users.length < 200) break;
  }
}
let sent = 0;
for (const p of people) {
  try {
    await mail.sendMail({
      from: `FreeMovie Portal <${GMAIL_USER}>`, to: p.email, subject: SUBJECT,
      text: `Hi ${p.user_metadata.first_name || p.user_metadata.full_name?.split(' ')[0] || 'there'},\n\n${MESSAGE}\n\nTo stop these emails, sign in at https://freemovies.podu.dev and untick "Email me updates", or reply to this message.`
    });
    sent++;
  } catch { console.log('One message failed'); }
}
console.log(`Sent ${sent} of ${people.length}`);
