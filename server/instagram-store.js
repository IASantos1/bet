import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { getSetting, setSetting } from './db.js';

const SETTING_KEY = 'instagram.connection.v1';
const ALGORITHM = 'aes-256-gcm';

function encryptionKey(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('Defina INSTAGRAM_TOKEN_ENCRYPTION_KEY com uma chave aleatória de 32 bytes em base64.');
  }
  let key;
  try { key = Buffer.from(value.trim(), 'base64'); } catch { key = Buffer.alloc(0); }
  if (key.length !== 32 || key.toString('base64').replace(/=+$/, '') !== value.trim().replace(/=+$/, '')) {
    throw new Error('INSTAGRAM_TOKEN_ENCRYPTION_KEY tem de ser uma chave base64 válida de 32 bytes.');
  }
  return key;
}

export function encryptInstagramToken(token, key) {
  if (typeof token !== 'string' || !token.trim()) throw new Error('Token Instagram inválido.');
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, encryptionKey(key), iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return {
    version: 1,
    algorithm: ALGORITHM,
    iv: iv.toString('base64'),
    ciphertext: ciphertext.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
  };
}

export function decryptInstagramToken(record, key) {
  if (!record || record.version !== 1 || record.algorithm !== ALGORITHM) throw new Error('Registo de token Instagram inválido.');
  const decipher = createDecipheriv(ALGORITHM, encryptionKey(key), Buffer.from(record.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(record.tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(record.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

export function createInstagramTokenStore(db, { key } = {}) {
  const secret = encryptionKey(key);
  return Object.freeze({
    save({
      accessToken,
      userId,
      expiresIn,
      tokenType = 'bearer',
      clientBusinessId = null,
      instagramAccounts = [],
      configId = null,
    }) {
      if (typeof userId !== 'string' && typeof userId !== 'number') throw new Error('Instagram user_id inválido.');
      const expiry = Number(expiresIn);
      const expiresAt = Number.isFinite(expiry) && expiry > 0
        ? new Date(Date.now() + expiry * 1000).toISOString()
        : null;
      const record = {
        token: encryptInstagramToken(accessToken, secret.toString('base64')),
        userId: String(userId),
        tokenType: String(tokenType).slice(0, 60),
        clientBusinessId: clientBusinessId ? String(clientBusinessId) : null,
        instagramAccounts: Array.isArray(instagramAccounts)
          ? instagramAccounts.map((account) => ({ id: String(account.id), username: String(account.username || '') }))
          : [],
        configId: configId ? String(configId) : null,
        expiresAt,
        updatedAt: new Date().toISOString(),
      };
      setSetting(db, SETTING_KEY, record);
      return { connected: true, userId: record.userId, expiresAt: record.expiresAt };
    },
    read() {
      const record = getSetting(db, SETTING_KEY, null);
      if (!record?.token) return null;
      return {
        accessToken: decryptInstagramToken(record.token, secret.toString('base64')),
        userId: record.userId,
        tokenType: record.tokenType,
        clientBusinessId: record.clientBusinessId || null,
        instagramAccounts: record.instagramAccounts || [],
        configId: record.configId || null,
        expiresAt: record.expiresAt || null,
        updatedAt: record.updatedAt,
      };
    },
    status() {
      const record = getSetting(db, SETTING_KEY, null);
      return record ? {
        connected: true,
        userId: record.userId,
        clientBusinessId: record.clientBusinessId || null,
        instagramAccounts: record.instagramAccounts || [],
        configId: record.configId || null,
        expiresAt: record.expiresAt || null,
        updatedAt: record.updatedAt,
      } : { connected: false };
    },
    clear() {
      setSetting(db, SETTING_KEY, null);
      return { connected: false };
    },
  });
}
