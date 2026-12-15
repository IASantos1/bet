import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';

const AUTH_URL = 'https://www.facebook.com/dialog/oauth';
const GRAPH_BASE = 'https://graph.facebook.com/v27.0';

// Meta's JSON, with the long numeric ids (Instagram ids have 17 digits, past JavaScript's exact integers)
// read as strings so no digit is lost.
async function metaJson(response) {
  const text = await response.text().catch(() => '');
  try {
    return JSON.parse(text.replace(/"(user_id|id|client_business_id)"\s*:\s*(\d{15,})/g, '"$1":"$2"'));
  } catch {
    return {};
  }
}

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
  try {
    const expected = createHmac('sha256', required(secret, 'INSTAGRAM_APP_SECRET')).update(payload).digest();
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

export function createInstagramOAuth({ appId, appSecret, configId, redirectUri, fetchImpl = globalThis.fetch }) {
  const clientId = required(appId, 'INSTAGRAM_APP_ID');
  const clientSecret = required(appSecret, 'INSTAGRAM_APP_SECRET');
  const configurationId = required(configId, 'INSTAGRAM_CONFIG_ID');
  const callbackUrl = required(redirectUri, 'INSTAGRAM_REDIRECT_URI');
  if (typeof fetchImpl !== 'function') throw new Error('É necessário disponibilizar fetch para a API da Meta.');
  const parsedRedirect = new URL(callbackUrl);
  if (parsedRedirect.protocol !== 'https:' || parsedRedirect.username || parsedRedirect.password) {
    throw new Error('INSTAGRAM_REDIRECT_URI tem de ser um URL HTTPS válido.');
  }

  async function graphGet(path, params = {}) {
    const url = new URL(`${GRAPH_BASE}/${path.replace(/^\//, '')}`);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }
    const response = await fetchImpl(url);
    const data = await metaJson(response);
    if (!response.ok || data.error) {
      throw new Error(String(data.error?.message || data.error_message || 'A Meta não conseguiu concluir uma consulta da API.').slice(0, 300));
    }
    return data;
  }

  return Object.freeze({
    authorizationUrl({ state } = {}) {
      const safeState = required(state, 'state OAuth');
      const url = new URL(AUTH_URL);
      url.searchParams.set('client_id', clientId);
      url.searchParams.set('config_id', configurationId);
      url.searchParams.set('display', 'popup');
      url.searchParams.set('override_default_response_type', 'true');
      url.searchParams.set('redirect_uri', callbackUrl);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('state', safeState);
      url.searchParams.set('prompt', 'login');
      return url.toString();
    },

    async exchangeCode(code) {
      const authorizationCode = required(code, 'code OAuth');
      return graphGet('oauth/access_token', {
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: callbackUrl,
        code: authorizationCode,
      });
    },

    async getConnectedAssets(accessToken) {
      const token = required(accessToken, 'token de acesso');
      const [business, accounts] = await Promise.all([
        graphGet('me', { fields: 'client_business_id', access_token: token }),
        graphGet('me/assigned_instagram_accounts', {
          fields: 'id,username',
          access_token: token,
        }),
      ]);
      if (!business.client_business_id) {
        throw new Error('A Meta não devolveu o identificador da empresa autorizada.');
      }
      if (!Array.isArray(accounts.data) || accounts.data.length === 0) {
        throw new Error('A Meta não devolveu nenhuma conta profissional do Instagram autorizada.');
      }
      return {
        clientBusinessId: String(business.client_business_id),
        instagramAccounts: accounts.data.map((account) => ({
          id: String(account.id),
          username: typeof account.username === 'string' ? account.username : '',
        })),
      };
    },
  });
}
