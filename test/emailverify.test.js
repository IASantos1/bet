// Email confirmation before the first deposit (only when email sending is configured).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';

const ADULT = {
  name: 'Ana Silva', birthdate: '1990-05-10', acceptTerms: true, nationality: 'Portuguesa',
  profession: 'Professor', country: 'Portugal', address: 'Rua de Teste 1', postalCode: '1000-100',
  idNumber: '12345678 9 ZZ1', nif: '210000009', password: 'segredo123',
};
function serverWith(brevo) {
  const db = openDb(':memory:');
  const server = createApp(db, { brevo, loginAttempts: 100, registrations: 100 }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  return { db, server, base };
}
const reg = (base, email) => fetch(`${base}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...ADULT, email }) });

test('with email configured: a new account must confirm the code before depositing', async () => {
  const sent = [];
  const brevo = { configured: true, sendEmail: async (m) => { sent.push(m); } };
  const { db, server, base } = serverWith(brevo);
  try {
    const r = await reg(base, 'ana@gmail.com');
    assert.equal(r.status, 201);
    const Cookie = r.headers.get('set-cookie').split(';')[0];
    assert.equal((await r.json()).user.emailVerified, false);
    assert.equal(sent.length, 1); // the confirmation email went out

    const dep = () => fetch(`${base}/api/wallet/deposit`, { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: '20', method: 'mbway' }) });
    let d = await dep();
    assert.equal(d.status, 403);
    assert.equal((await d.json()).code, 'EMAIL_UNVERIFIED');

    const code = db.prepare("SELECT email_code FROM users WHERE email = 'ana@gmail.com'").get().email_code;
    const v = await fetch(`${base}/api/me/email/verify`, { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
    assert.equal((await v.json()).verified, true);

    d = await dep(); // the email gate no longer blocks (any other error is not EMAIL_UNVERIFIED)
    assert.notEqual((await d.json()).code, 'EMAIL_UNVERIFIED');
  } finally { server.close(); db.close(); }
});

test('without email configured: the account is verified and can deposit', async () => {
  const { db, server, base } = serverWith(null);
  try {
    const r = await reg(base, 'rui@gmail.com');
    assert.equal((await r.json()).user.emailVerified, true);
    const Cookie = r.headers.get('set-cookie').split(';')[0];
    const d = await fetch(`${base}/api/wallet/deposit`, { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: '20', method: 'mbway' }) });
    assert.notEqual((await d.json()).code, 'EMAIL_UNVERIFIED');
  } finally { server.close(); db.close(); }
});

test('wrong code is refused', async () => {
  const brevo = { configured: true, sendEmail: async () => {} };
  const { db, server, base } = serverWith(brevo);
  try {
    const r = await reg(base, 'zec@gmail.com');
    const Cookie = r.headers.get('set-cookie').split(';')[0];
    const v = await fetch(`${base}/api/me/email/verify`, { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ code: '000000' }) });
    assert.equal(v.status, 400);
    assert.equal(db.prepare("SELECT email_verified FROM users WHERE email = 'zec@gmail.com'").get().email_verified, 0);
  } finally { server.close(); db.close(); }
});
