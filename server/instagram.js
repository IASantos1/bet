import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';

const AUTH_URL = 'https://www.instagram.com/oauth/authorize';
const TOKEN_URL = 'https://api.instagram.com/oauth/access_token';
const LONG_LIVED_TOKEN_URL = 'https://graph.instagram.com/access_token';
const REFRESH_TOKEN_URL = 'https://graph.instagram.com/refresh_access_token';
const PROFILE_URL = 'https://graph.instagram.com/me';

export const INSTAGRAM_PUBLISH_SCOPES = Object.freeze([
  'instagram_business_basic',
  'instagram_business_content_publish',
]);

// Meta's JSON, with the long numeric ids (Instagram user ids have 17 digits, past JavaScript's exact integers)
// read as strings so no digit is lost.
async function metaJson(response) {
  const text = await response.text().catch(() => '');
  try {
    return JSON.parse(text.replace(/"(user_id|id)"\s*:\s*(\d{15,})/g, '"$1":"$2"'));
  } catch {
    return {};
  }
}

/** Meta's own error text (never a token): `error_message`, `error.message` or `error_description`. */
export const metaError = (data) => String(data?.error_message || data?.error?.message || data?.error_description || '').slice(0, 300);

function required(value, name) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Configuração Instagram em falta: ${name}`);
  return value.trim();
}

export function createInstagramState(secret, now = Date.now()) {
  const key = required(secret, 'INSTAGRAM_APP_SECRET');
  const payload = Buffer.from(JSON.stringify({
    issuedAt: now,
    nonce: randomBytes(24).toString('base64url'),
  })).toString('base64url');
  const signature = createHmac('sha256', key).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyInstagramState(state, secret, { now = Date.now(), maxAgeMs = 10 * 60_000 } = {}) {
  if (typeof state !== 'string' || state.length > 2048) return false;
  const [payload, signature, extra] = state.split('.');
  if (!payload || !signature || extra) return false;
  let expected;
  try {
    expected = createHmac('sha256', required(secret, 'INSTAGRAM_APP_SECRET')).update(payload).digest();
    const actual = Buffer.from(signature, 'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return Number.isFinite(decoded.issuedAt)
      && decoded.issuedAt <= now
      && now - decoded.issuedAt <= maxAgeMs
      && typeof decoded.nonce === 'string'
      && decoded.nonce.length >= 16;
  } catch {
    return false;
  }
}

export function createInstagramOAuth({ appId, appSecret, redirectUri, fetchImpl = globalThis.fetch }) {
  const clientId = required(appId, 'INSTAGRAM_APP_ID');
  const clientSecret = required(appSecret, 'INSTAGRAM_APP_SECRET');
  const callbackUrl = required(redirectUri, 'INSTAGRAM_REDIRECT_URI');
  if (typeof fetchImpl !== 'function') throw new Error('É necessário disponibilizar fetch para a API do Instagram.');
  const parsedRedirect = new URL(callbackUrl);
  if (parsedRedirect.protocol !== 'https:' || parsedRedirect.username || parsedRedirect.password) {
    throw new Error('INSTAGRAM_REDIRECT_URI tem de ser um URL HTTPS válido.');
  }

  return Object.freeze({
    authorizationUrl({ state, scopes = INSTAGRAM_PUBLISH_SCOPES } = {}) {
      const safeState = required(state, 'state OAuth');
      if (!Array.isArray(scopes) || scopes.length === 0 || scopes.some((scope) => typeof scope !== 'string' || !/^[a-z_]+$/.test(scope))) {
        throw new Error('Permissões Instagram inválidas.');
      }
      const url = new URL(AUTH_URL);
      url.searchParams.set('client_id', clientId);
      url.searchParams.set('redirect_uri', callbackUrl);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('scope', scopes.join(','));
      url.searchParams.set('state', safeState);
      return url.toString();
    },

    async exchangeCode(code) {
      const authorizationCode = required(code, 'code OAuth');
      const body = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'authorization_code',
        redirect_uri: callbackUrl,
        code: authorizationCode,
      });
      const response = await fetchImpl(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      });
      const raw = await metaJson(response);
      // Instagram Login for business answers { data: [{ access_token, user_id, permissions }] }; the older shape is flat.
      const data = Array.isArray(raw.data) ? raw.data[0] || {} : raw;
      if (!response.ok || !data.access_token || !data.user_id) {
        throw new Error(metaError(raw) || 'A Meta não devolveu um token de acesso válido.');
      }
      return { ...data, user_id: String(data.user_id) };
    },

    async exchangeLongLivedToken(shortLivedToken) {
      const token = required(shortLivedToken, 'token de curta duração');
      const url = new URL(LONG_LIVED_TOKEN_URL);
      url.searchParams.set('grant_type', 'ig_exchange_token');
      url.searchParams.set('client_secret', clientSecret);
      url.searchParams.set('access_token', token);
      const response = await fetchImpl(url);
      const data = await metaJson(response);
      if (!response.ok || !data.access_token) {
        throw new Error(metaError(data) || 'Não foi possível obter o token de longa duração.');
      }
      return data;
    },

    /** The connected professional account: { user_id, username } (Instagram API with Instagram Login). */
    async getProfile(accessToken) {
      const token = required(accessToken, 'token de acesso');
      const url = new URL(PROFILE_URL);
      url.searchParams.set('fields', 'user_id,username');
      url.searchParams.set('access_token', token);
      const response = await fetchImpl(url);
      const data = await metaJson(response);
      if (!response.ok || data.error) throw new Error(metaError(data) || 'Não foi possível ler a conta do Instagram.');
      return data;
    },

    async refreshLongLivedToken(longLivedToken) {
      const token = required(longLivedToken, 'token de longa duração');
      const url = new URL(REFRESH_TOKEN_URL);
      url.searchParams.set('grant_type', 'ig_refresh_token');
      url.searchParams.set('access_token', token);
      const response = await fetchImpl(url);
      const data = await metaJson(response);
      if (!response.ok || !data.access_token) {
        throw new Error(metaError(data) || 'Não foi possível renovar o token do Instagram.');
      }
      return data;
    },
  });
}
