// Passkeys: the WebAuthn core (parsing attestation, verifying assertions). We build real authenticator data
// and sign it with a generated EC P-256 key, so the signature path is exercised end to end — no mocks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import { verifyRegistration, verifyAssertion, newChallenge, fromB64url, b64url } from '../server/webauthn.js';

// ---------- a tiny CBOR encoder, just for the fixtures ----------
function head(mt, n) {
  if (n < 24) return Buffer.from([(mt << 5) | n]);
  if (n < 256) return Buffer.from([(mt << 5) | 24, n]);
  if (n < 65536) return Buffer.from([(mt << 5) | 25, n >> 8, n & 255]);
  const b = Buffer.alloc(5); b[0] = (mt << 5) | 26; b.writeUInt32BE(n, 1); return b;
}
function enc(v) {
  if (typeof v === 'number' && Number.isInteger(v)) return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v]);
  if (typeof v === 'string') { const s = Buffer.from(v, 'utf8'); return Buffer.concat([head(3, s.length), s]); }
  if (Array.isArray(v)) return Buffer.concat([head(4, v.length), ...v.map(enc)]);
  if (v instanceof Map) { const parts = [head(5, v.size)]; for (const [k, val] of v) { parts.push(enc(k), enc(val)); } return Buffer.concat(parts); }
  throw new Error('enc: tipo não suportado');
}

// ---------- build an authenticator's view of a credential ----------
const RP_ID = 'bet62.plus';
const ORIGIN = 'https://bet62.plus';

function coseEc(pubJwk) {
  return enc(new Map([
    [1, 2],            // kty: EC2
    [3, -7],           // alg: ES256
    [-1, 1],           // crv: P-256
    [-2, fromB64url(pubJwk.x)],
    [-3, fromB64url(pubJwk.y)],
  ]));
}
function authData({ rpId = RP_ID, uv = true, up = true, at = false, signCount = 0, credId, cose }) {
  const flags = (up ? 0x01 : 0) | (uv ? 0x04 : 0) | (at ? 0x40 : 0);
  const head37 = Buffer.concat([createHash('sha256').update(rpId).digest(), Buffer.from([flags]), (() => { const b = Buffer.alloc(4); b.writeUInt32BE(signCount); return b; })()]);
  if (!at) return head37;
  const aaguid = Buffer.alloc(16);
  const len = Buffer.alloc(2); len.writeUInt16BE(credId.length);
  return Buffer.concat([head37, aaguid, len, credId, cose]);
}
function clientData(type, challenge, origin = ORIGIN) {
  return Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }), 'utf8');
}

function makeCredential() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pubJwk = publicKey.export({ format: 'jwk' });
  const credId = Buffer.from(b64url(createHash('sha256').update(String(Math.random())).digest()).slice(0, 20));
  return { privateKey, pubJwk, credId, cose: coseEc(pubJwk) };
}

test('registration: parses the credential and public key from a "none" attestation', () => {
  const challenge = newChallenge();
  const { credId, cose } = makeCredential();
  const ad = authData({ at: true, credId, cose, signCount: 0 });
  const attObj = enc(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', ad]]));
  const out = verifyRegistration({
    attestationObject: attObj, clientDataJSON: clientData('webauthn.create', challenge),
    challenge, origins: [ORIGIN], rpId: RP_ID,
  });
  assert.equal(out.credId, b64url(credId));
  assert.equal(out.alg, -7);
  assert.equal(out.jwk.kty, 'EC');
  assert.equal(out.signCount, 0);
});

test('registration: rejects a wrong RP, a wrong challenge and a missing UV', () => {
  const challenge = newChallenge();
  const { credId, cose } = makeCredential();
  const good = (extra) => verifyRegistration({
    attestationObject: enc(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData({ at: true, credId, cose, ...extra })]])),
    clientDataJSON: clientData('webauthn.create', challenge), challenge, origins: [ORIGIN], rpId: RP_ID,
  });
  assert.throws(() => good({ rpId: 'evil.com' }), /RP ID/);
  assert.throws(() => good({ uv: false }), /biométrica/);
  assert.throws(() => verifyRegistration({
    attestationObject: enc(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData({ at: true, credId, cose })]])),
    clientDataJSON: clientData('webauthn.create', 'outro-desafio-qualquer'), challenge, origins: [ORIGIN], rpId: RP_ID,
  }), /Desafio/);
});

function assertionOf(cred, challenge, { signCount = 1, origin = ORIGIN, uv = true } = {}) {
  const ad = authData({ at: false, signCount, uv });
  const cd = clientData('webauthn.get', challenge, origin);
  const signed = Buffer.concat([ad, createHash('sha256').update(cd).digest()]);
  const signature = cryptoSign('sha256', signed, cred.privateKey);
  return { authenticatorData: ad, clientDataJSON: cd, signature };
}

test('assertion: a genuine signature passes and the counter advances', () => {
  const cred = makeCredential();
  const challenge = newChallenge();
  const a = assertionOf(cred, challenge, { signCount: 5 });
  const out = verifyAssertion({ ...a, jwk: cred.pubJwk, challenge, origins: [ORIGIN], rpId: RP_ID, storedCount: 0 });
  assert.equal(out.signCount, 5);
});

test('assertion: a tampered signature, wrong key, replayed counter or bad origin all fail', () => {
  const cred = makeCredential();
  const other = makeCredential();
  const challenge = newChallenge();
  const a = assertionOf(cred, challenge, { signCount: 5 });
  // tampered signature
  const bad = { ...a, signature: Buffer.concat([a.signature.subarray(0, a.signature.length - 1), Buffer.from([a.signature.at(-1) ^ 1])]) };
  assert.throws(() => verifyAssertion({ ...bad, jwk: cred.pubJwk, challenge, origins: [ORIGIN], rpId: RP_ID }), /Assinatura/);
  // wrong public key
  assert.throws(() => verifyAssertion({ ...a, jwk: other.pubJwk, challenge, origins: [ORIGIN], rpId: RP_ID }), /Assinatura/);
  // counter not advancing (clone)
  assert.throws(() => verifyAssertion({ ...a, jwk: cred.pubJwk, challenge, origins: [ORIGIN], rpId: RP_ID, storedCount: 5 }), /Contador/);
  // foreign origin
  const b = assertionOf(cred, challenge, { signCount: 6, origin: 'https://phish.example' });
  assert.throws(() => verifyAssertion({ ...b, jwk: cred.pubJwk, challenge, origins: [ORIGIN], rpId: RP_ID }), /Origem/);
});

test('assertion: a phone that keeps no counter (0/0) is accepted', () => {
  const cred = makeCredential();
  const challenge = newChallenge();
  const a = assertionOf(cred, challenge, { signCount: 0 });
  const out = verifyAssertion({ ...a, jwk: cred.pubJwk, challenge, origins: [ORIGIN], rpId: RP_ID, storedCount: 0 });
  assert.equal(out.signCount, 0);
});
