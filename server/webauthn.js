// Passkeys (WebAuthn) — "entrar com a cara / impressão digital". The biometric stays on the phone: the
// device (Face ID / Touch ID / Windows Hello) checks it and signs a challenge; the server only verifies the
// signature against a public key kept here. No face/fingerprint data ever reaches us. This is the standard
// FIDO2 way banks and the big platforms do it — unlike a home-made camera check, it cannot be fooled by a
// photo and the user's biometric never leaves their device.
//
// Hand-rolled, like totp.js, to avoid a heavy dependency on a security-critical path. We only ever handle
// platform authenticators with attestation "none" (no attestation statement to validate), so the surface is
// small: parse the authenticator data, read the public key, and verify ES256/RS256 signatures with the
// built-in crypto. Everything here is a pure function; the routes and the database live in app.js.
import { createHash, createPublicKey, verify as cryptoVerify, randomBytes, timingSafeEqual } from 'node:crypto';

export const b64url = (buf) => Buffer.from(buf).toString('base64url');
export const fromB64url = (s) => Buffer.from(String(s || ''), 'base64url');
/** A fresh 32-byte challenge, as the base64url string we store and compare against. */
export const newChallenge = () => randomBytes(32).toString('base64url');

// A constant-time compare of two base64url strings (the challenge the browser echoes vs. the one we issued).
function sameB64(a, b) {
  const x = fromB64url(a);
  const y = fromB64url(b);
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

// ---------- a minimal CBOR decoder (RFC 8949) ----------
// Enough for WebAuthn: unsigned/negative integers, byte and text strings, arrays and maps, and the three
// simple values. Indefinite lengths and tags do not appear in the structures we read. Returns [value, next].
function readLen(buf, ai, pos) {
  if (ai < 24) return [ai, pos];
  if (ai === 24) return [buf.readUInt8(pos), pos + 1];
  if (ai === 25) return [buf.readUInt16BE(pos), pos + 2];
  if (ai === 26) return [buf.readUInt32BE(pos), pos + 4];
  if (ai === 27) return [Number(buf.readBigUInt64BE(pos)), pos + 8];
  throw new Error('CBOR: comprimento inválido.');
}

function cbor(buf, pos = 0) {
  if (pos >= buf.length) throw new Error('CBOR: dados truncados.');
  const first = buf[pos++];
  const mt = first >> 5;
  const ai = first & 0x1f;
  if (mt === 0) { const [n, p] = readLen(buf, ai, pos); return [n, p]; }
  if (mt === 1) { const [n, p] = readLen(buf, ai, pos); return [-1 - n, p]; }
  if (mt === 2) { const [n, p] = readLen(buf, ai, pos); return [buf.subarray(p, p + n), p + n]; }
  if (mt === 3) { const [n, p] = readLen(buf, ai, pos); return [buf.toString('utf8', p, p + n), p + n]; }
  if (mt === 4) {
    let [n, p] = readLen(buf, ai, pos); const out = [];
    for (let i = 0; i < n; i++) { const [v, np] = cbor(buf, p); out.push(v); p = np; }
    return [out, p];
  }
  if (mt === 5) {
    let [n, p] = readLen(buf, ai, pos); const out = new Map();
    for (let i = 0; i < n; i++) { const [k, kp] = cbor(buf, p); const [v, vp] = cbor(buf, kp); out.set(k, v); p = vp; }
    return [out, p];
  }
  if (mt === 7) {
    if (ai === 20) return [false, pos];
    if (ai === 21) return [true, pos];
    if (ai === 22) return [null, pos];
    throw new Error('CBOR: valor simples não suportado.');
  }
  throw new Error('CBOR: tipo não suportado.');
}

// ---------- COSE public key → a JWK we can store and re-import ----------
// WebAuthn gives the public key as a COSE_Key (a CBOR map with integer labels). We accept the two algorithms
// platform authenticators use: ES256 (EC P-256, alg -7) and RS256 (RSA, alg -257).
function coseToJwk(coseBuf) {
  const [m] = cbor(Buffer.from(coseBuf));
  const kty = m.get(1);
  const alg = m.get(3);
  if (kty === 2) { // EC2
    if (m.get(-1) !== 1) throw new Error('Curva não suportada (apenas P-256).');
    const x = m.get(-2); const y = m.get(-3);
    if (!Buffer.isBuffer(x) || !Buffer.isBuffer(y) || x.length !== 32 || y.length !== 32) throw new Error('Chave EC inválida.');
    return { jwk: { kty: 'EC', crv: 'P-256', x: b64url(x), y: b64url(y) }, alg: -7 };
  }
  if (kty === 3) { // RSA
    const n = m.get(-1); const e = m.get(-2);
    if (!Buffer.isBuffer(n) || !Buffer.isBuffer(e)) throw new Error('Chave RSA inválida.');
    return { jwk: { kty: 'RSA', n: b64url(n), e: b64url(e) }, alg: -257 };
  }
  throw new Error('Tipo de chave não suportado.');
}

// ---------- authenticator data ----------
// 32-byte rpIdHash · 1 flag byte (bit0 UP, bit2 UV, bit6 AT) · 4-byte sign count · [attested credential data].
function parseAuthData(ad) {
  if (ad.length < 37) throw new Error('authenticatorData inválido.');
  const rpIdHash = ad.subarray(0, 32);
  const flags = ad[32];
  const signCount = ad.readUInt32BE(33);
  const result = { rpIdHash, up: !!(flags & 0x01), uv: !!(flags & 0x04), at: !!(flags & 0x40), signCount };
  if (result.at) {
    if (ad.length < 55) throw new Error('Credencial ausente nos dados.');
    const credIdLen = ad.readUInt16BE(53);
    result.credId = ad.subarray(55, 55 + credIdLen);
    result.cose = ad.subarray(55 + credIdLen);
  }
  return result;
}

// Common checks on the clientDataJSON the browser signs over (type, our challenge, an allowed origin).
function checkClientData(clientDataJSON, expectType, challenge, origins) {
  let client;
  try { client = JSON.parse(Buffer.from(clientDataJSON).toString('utf8')); } catch { throw new Error('clientDataJSON inválido.'); }
  if (client.type !== expectType) throw new Error('Tipo de operação inesperado.');
  if (!sameB64(client.challenge || '', challenge)) throw new Error('Desafio inválido ou expirado.');
  if (!origins.includes(client.origin)) throw new Error('Origem não permitida.');
  return client;
}

/**
 * Enrolment. Validates the attestation (we require user presence + user verification and that the credential
 * is bound to our RP) and returns what to store: the credential id, its public key as a JWK, and the counter.
 */
export function verifyRegistration({ attestationObject, clientDataJSON, challenge, origins, rpId, requireUV = true }) {
  checkClientData(clientDataJSON, 'webauthn.create', challenge, origins);
  const [att] = cbor(Buffer.from(attestationObject));
  const authData = att.get('authData');
  if (!Buffer.isBuffer(authData)) throw new Error('attestationObject inválido.');
  const { rpIdHash, up, uv, at, credId, cose } = parseAuthData(authData);
  if (!at || !credId || !cose) throw new Error('A credencial não foi criada.');
  if (!up) throw new Error('Presença do utilizador não confirmada.');
  if (requireUV && !uv) throw new Error('Verificação biométrica necessária.');
  if (!timingSafeEqual(rpIdHash, createHash('sha256').update(rpId).digest())) throw new Error('Domínio (RP ID) inválido.');
  const { jwk, alg } = coseToJwk(cose);
  return { credId: b64url(credId), jwk, alg, signCount: authData.readUInt32BE(33) };
}

/**
 * Sign-in. Verifies the assertion signature with the stored public key and enforces the signature counter
 * (a counter that goes backwards means a cloned authenticator). Returns the new counter to store.
 */
export function verifyAssertion({ authenticatorData, clientDataJSON, signature, jwk, challenge, origins, rpId, requireUV = true, storedCount = 0 }) {
  checkClientData(clientDataJSON, 'webauthn.get', challenge, origins);
  const ad = Buffer.from(authenticatorData);
  const { rpIdHash, up, uv, signCount } = parseAuthData(ad);
  if (!up) throw new Error('Presença do utilizador não confirmada.');
  if (requireUV && !uv) throw new Error('Verificação biométrica necessária.');
  if (!timingSafeEqual(rpIdHash, createHash('sha256').update(rpId).digest())) throw new Error('Domínio (RP ID) inválido.');
  const clientHash = createHash('sha256').update(Buffer.from(clientDataJSON)).digest();
  const signed = Buffer.concat([ad, clientHash]);
  let key;
  try { key = createPublicKey({ key: jwk, format: 'jwk' }); } catch { throw new Error('Chave pública inválida.'); }
  // ES256 and RS256 both hash with SHA-256; Node reads the EC signature as DER, exactly what WebAuthn sends.
  const ok = cryptoVerify('sha256', signed, key, Buffer.from(signature));
  if (!ok) throw new Error('Assinatura inválida.');
  // 0/0 means the authenticator does not keep a counter (common on phones); only a real regression is a clone.
  if (signCount !== 0 && signCount <= storedCount) throw new Error('Contador de assinatura inválido.');
  return { signCount };
}

/**
 * The relying-party id and the allowed origins for this request. The RP ID is the site's host (no port); a
 * passkey is bound to it. Behind a proxy the public host can arrive as X-Forwarded-Host (same as the CSRF
 * origin check). On localhost we also allow http for development.
 */
export function rpInfo(req) {
  const hosts = [req.get('host'), ...String(req.get('x-forwarded-host') || '').split(',')]
    .map((h) => (h || '').trim()).filter(Boolean);
  const host = hosts[0] || 'localhost';
  const rpId = host.split(':')[0];
  const origins = [];
  for (const h of hosts) {
    origins.push(`https://${h}`);
    if (/^(localhost|127\.0\.0\.1)(:|$)/.test(h)) origins.push(`http://${h}`);
  }
  return { rpId, origins };
}

/** The tables this feature needs (credentials kept per user; challenges are short-lived and single-use). */
export function ensureWebauthnTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS webauthn_credentials (
      id           INTEGER PRIMARY KEY,
      user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      cred_id      TEXT    NOT NULL UNIQUE,
      public_key   TEXT    NOT NULL,
      alg          INTEGER NOT NULL,
      counter      INTEGER NOT NULL DEFAULT 0,
      transports   TEXT,
      name         TEXT,
      created_at   TEXT    NOT NULL,
      last_used_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_webauthn_cred_user ON webauthn_credentials(user_id);
    CREATE TABLE IF NOT EXISTS webauthn_challenges (
      id         TEXT    PRIMARY KEY,
      challenge  TEXT    NOT NULL,
      user_id    INTEGER,
      kind       TEXT    NOT NULL,
      expires_at TEXT    NOT NULL
    );
  `);
}
