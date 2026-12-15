import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createInstagramTokenStore, decryptInstagramToken, encryptInstagramToken } from '../server/instagram-store.js';

const key = randomBytes(32).toString('base64');

function memoryDb() {
  const values = new Map();
  return {
    values,
    prepare(sql) {
      if (sql.startsWith('SELECT value')) return { get: (name) => values.has(name) ? { value: JSON.stringify(values.get(name)) } : null };
      if (sql.startsWith('INSERT INTO settings')) return { run: (name, value) => values.set(name, JSON.parse(value)) };
      throw new Error('SQL inesperado');
    },
  };
}

test('encrypts tokens and rejects tampering or the wrong key', () => {
  const encrypted = encryptInstagramToken('IGAA-secret-token', key);
  assert.notEqual(encrypted.ciphertext, Buffer.from('IGAA-secret-token').toString('base64'));
  assert.equal(decryptInstagramToken(encrypted, key), 'IGAA-secret-token');
  assert.throws(() => decryptInstagramToken(encrypted, randomBytes(32).toString('base64')));
  assert.throws(() => decryptInstagramToken({ ...encrypted, tag: Buffer.alloc(16).toString('base64') }, key));
});

test('persists encrypted tokens and exposes status without returning secrets', () => {
  const db = memoryDb();
  const store = createInstagramTokenStore(db, { key });
  const saved = store.save({ accessToken: 'IGAA-secret-token', userId: 12345, expiresIn: 3600 });
  assert.equal(saved.connected, true);
  assert.equal(store.status().userId, '12345');
  assert.equal(store.read().accessToken, 'IGAA-secret-token');
  assert.equal(JSON.stringify([...db.values.values()]).includes('IGAA-secret-token'), false);
  assert.deepEqual(store.clear(), { connected: false });
  assert.equal(store.read(), null);
});

test('requires a valid 32-byte base64 encryption key', () => {
  assert.throws(() => createInstagramTokenStore(memoryDb(), { key: 'short' }), /32 bytes/);
});
