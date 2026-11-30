// Passkeys over HTTP: enrol a credential while signed in, then sign in again with only the passkey (a fresh
// client, no password). The browser/authenticator is simulated with a generated EC key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import { openDb } from '../server/db.js';
import { seed } from '../server/seed.js';
import { createApp } from '../server/app.js';

// --- tiny CBOR encoder + authenticator fixtures (same shape a real platform authenticator returns) ---
function head(mt, n) {
  if (n < 24) return Buffer.from([(mt << 5) | n]);
  if (n < 256) return Buffer.from([(mt << 5) | 24, n]);
  const b = Buffer.alloc(3); b[0] = (mt << 5) | 25; b.writeUInt16BE(n, 1); return b;
}
function enc(v) {
  if (typeof v === 'number') return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v]);
  if (typeof v === 'string') { const s = Buffer.from(v, 'utf8'); return Buffer.concat([head(3, s.length), s]); }
  if (Array.isArray(v)) return Buffer.concat([head(4, v.length), ...v.map(enc)]);
  if (v instanceof Map) { const p = [head(5, v.size)]; for (const [k, val] of v) p.push(enc(k), enc(val)); return Buffer.concat(p); }
  throw new Error('enc');
}
const u64 = (s) => Buffer.from(s, 'base64url');
const b64 = (b) => Buffer.from(b).toString('base64url');

function makeAuthenticator() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' });
  const cose = enc(new Map([[1, 2], [3, -7], [-1, 1], [-2, u64(jwk.x)], [-3, u64(jwk.y)]]));
  const credId = createHash('sha256').update(String(Math.random())).digest().subarray(0, 20);
  return { privateKey, cose, credId };
}
function authData(rpId, { at, credId, cose, signCount = 0 }) {
  const flags = 0x01 | 0x04 | (at ? 0x40 : 0); // UP + UV (+ AT)
  const sc = Buffer.alloc(4); sc.writeUInt32BE(signCount);
  const base = Buffer.concat([createHash('sha256').update(rpId).digest(), Buffer.from([flags]), sc]);
  if (!at) return base;
  const len = Buffer.alloc(2); len.writeUInt16BE(credId.length);
  return Buffer.concat([base, Buffer.alloc(16), len, credId, cose]);
}
const clientData = (type, challenge, origin) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));

// pull one cookie value out of a fetch response's Set-Cookie list
function cookie(res, name) {
  for (const c of res.headers.getSetCookie()) { const m = c.match(new RegExp(`^${name}=([^;]+)`)); if (m) return `${name}=${m[1]}`; }
  return null;
}

test('passkey: enrol while signed in, then sign in again with only the passkey', async () => {
  const db = openDb(':memory:');
  seed(db);
  const server = createApp(db, { loginAttempts: 100 }).listen(0);
  try {
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;
    const rpId = '127.0.0.1';
    const origin = base;
    const auth = makeAuthenticator();

    // sign in with the seeded admin to enrol a passkey
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@classicbet.local', password: 'admin12345' }) });
    const session = cookie(login, 'cb_session');
    assert.ok(session, 'got a session cookie');

    // options → challenge + a short-lived cb_wa cookie
    const optRes = await fetch(`${base}/api/me/passkey/options`, { method: 'POST', headers: { Cookie: session, 'Content-Type': 'application/json' }, body: '{}' });
    const opt = await optRes.json();
    const waCookie = cookie(optRes, 'cb_wa');
    assert.ok(opt.challenge && waCookie, 'got a challenge and its cookie');
    assert.equal(opt.rp.id, rpId);

    // the "authenticator" builds the attestation for that challenge
    const ad = authData(rpId, { at: true, credId: auth.credId, cose: auth.cose, signCount: 0 });
    const attObj = enc(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', ad]]));
    const reg = await fetch(`${base}/api/me/passkey/register`, {
      method: 'POST', headers: { Cookie: `${session}; ${waCookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'iPhone de teste', credential: { id: b64(auth.credId), response: { attestationObject: b64(attObj), clientDataJSON: b64(clientData('webauthn.create', opt.challenge, origin)) } } }),
    });
    assert.equal(reg.status, 201);
    const { passkeys } = await reg.json();
    assert.equal(passkeys.length, 1);
    assert.equal(passkeys[0].name, 'iPhone de teste');

    // Login options with an email return ONLY that account's keys (so the phone shows just that one);
    // without an email they stay discoverable (empty = the phone offers every saved passkey).
    const targeted = await (await fetch(`${base}/api/auth/passkey/options`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@classicbet.local' }) })).json();
    assert.equal(targeted.allowCredentials.length, 1);
    assert.equal(targeted.allowCredentials[0].id, b64(auth.credId));
    const discover = await (await fetch(`${base}/api/auth/passkey/options`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
    assert.equal(discover.allowCredentials.length, 0);

    // --- fresh client (no session): sign in with the passkey only ---
    const lOptRes = await fetch(`${base}/api/auth/passkey/options`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const lOpt = await lOptRes.json();
    const lWa = cookie(lOptRes, 'cb_wa');
    assert.ok(lOpt.challenge && lWa);

    const lad = authData(rpId, { at: false, signCount: 1 });
    const lcd = clientData('webauthn.get', lOpt.challenge, origin);
    const signature = cryptoSign('sha256', Buffer.concat([lad, createHash('sha256').update(lcd).digest()]), auth.privateKey);
    const loginRes = await fetch(`${base}/api/auth/passkey/login`, {
      method: 'POST', headers: { Cookie: lWa, 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: { id: b64(auth.credId), response: { authenticatorData: b64(lad), clientDataJSON: b64(lcd), signature: b64(signature) } } }),
    });
    assert.equal(loginRes.status, 200);
    const body = await loginRes.json();
    assert.equal(body.user.email, 'admin@classicbet.local');
    const newSession = cookie(loginRes, 'cb_session');
    assert.ok(newSession, 'passkey sign-in opened a session');

    // the session works
    const me = await (await fetch(`${base}/api/me`, { headers: { Cookie: newSession } })).json();
    assert.equal(me.user.email, 'admin@classicbet.local');
  } finally {
    server.close();
    db.close();
  }
});

test('passkey: a reused (consumed) challenge is rejected', async () => {
  const db = openDb(':memory:');
  seed(db);
  const server = createApp(db, { loginAttempts: 100 }).listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const lOptRes = await fetch(`${base}/api/auth/passkey/options`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const lWa = cookie(lOptRes, 'cb_wa');
    // an unknown credential id — but the point is the challenge is single-use: first call consumes it
    const body = JSON.stringify({ credential: { id: b64(Buffer.from('nope')), response: { authenticatorData: b64(Buffer.alloc(37)), clientDataJSON: b64(Buffer.from('{}')), signature: b64(Buffer.alloc(8)) } } });
    const first = await fetch(`${base}/api/auth/passkey/login`, { method: 'POST', headers: { Cookie: lWa, 'Content-Type': 'application/json' }, body });
    assert.equal(first.status, 401); // consumed the challenge (unknown credential)
    const second = await fetch(`${base}/api/auth/passkey/login`, { method: 'POST', headers: { Cookie: lWa, 'Content-Type': 'application/json' }, body });
    assert.equal(second.status, 400); // challenge already used / gone
  } finally {
    server.close();
    db.close();
  }
});
