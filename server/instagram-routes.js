import { createHash, timingSafeEqual } from 'node:crypto';
import { getSetting, setSetting } from './db.js';
import { createInstagramOAuth, createInstagramState, verifyInstagramState } from './instagram.js';
import { createInstagramTokenStore } from './instagram-store.js';

const PENDING_STATE_KEY = 'instagram.oauth.pending.v1';
const CALLBACK_PATH = '/auth/instagram/callback';

function stateDigest(state) {
  return createHash('sha256').update(state).digest();
}

function sameDigest(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left, 'hex');
  const b = Buffer.from(right, 'hex');
  return a.length === 32 && b.length === 32 && timingSafeEqual(a, b);
}

function oauthFromEnv(env, fetchImpl) {
  return createInstagramOAuth({
    appId: env.INSTAGRAM_APP_ID,
    appSecret: env.INSTAGRAM_APP_SECRET,
    redirectUri: env.INSTAGRAM_REDIRECT_URI,
    fetchImpl,
  });
}

function plain(res, status, message) {
  return res.status(status).type('text/plain; charset=utf-8').send(message);
}

/**
 * Mounts the admin-only OAuth entry point and the public Meta redirect.
 * The callback accepts only the exact, short-lived state issued by the admin
 * entry point, and consumes it before making any outbound token request.
 */
export function mountInstagramRoutes({
  app,
  admin,
  db,
  env = process.env,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
} = {}) {
  if (!app?.get || !admin?.get || !db) throw new Error('Instagram routes precisam de app, admin e db.');

  const connect = (_req, res, next) => {
    try {
      const oauth = oauthFromEnv(env, fetchImpl);
      const state = createInstagramState(env.INSTAGRAM_APP_SECRET, now());
      setSetting(db, PENDING_STATE_KEY, {
        digest: stateDigest(state).toString('hex'),
        expiresAt: new Date(now() + 10 * 60_000).toISOString(),
      });
      return res.redirect(302, oauth.authorizationUrl({ state }));
    } catch (error) {
      return next(error);
    }
  };

  const callback = async (req, res) => {
    const state = typeof req.query?.state === 'string' ? req.query.state : '';
    const pending = getSetting(db, PENDING_STATE_KEY, null);
    const valid = state
      && verifyInstagramState(state, env.INSTAGRAM_APP_SECRET, { now: now() })
      && pending
      && Date.parse(pending.expiresAt) > now()
      && sameDigest(pending.digest, stateDigest(state).toString('hex'));

    if (!valid) return plain(res, 400, 'Pedido de ligação inválido ou expirado. Volte ao painel e inicie novamente.');
    // Consume first: retries, duplicate callbacks and concurrent requests cannot reuse this state.
    setSetting(db, PENDING_STATE_KEY, null);

    if (req.query?.error) {
      return plain(res, 400, 'A autorização do Instagram foi cancelada ou recusada. Pode tentar novamente no painel.');
    }
    const code = typeof req.query?.code === 'string' ? req.query.code : '';
    if (!code || code.length > 2048) return plain(res, 400, 'A Meta não devolveu um código de autorização válido.');

    // Which step failed is shown (with Meta's own error text, never a code or token), so the setup can be fixed.
    let step = 'configuração do servidor (variáveis INSTAGRAM_*)';
    try {
      const oauth = oauthFromEnv(env, fetchImpl);
      step = 'troca do código pelo token (Instagram app ID / app secret / redirect URI)';
      const shortLived = await oauth.exchangeCode(code);
      step = 'token de longa duração (Instagram app secret)';
      const longLived = await oauth.exchangeLongLivedToken(shortLived.access_token);
      // The account's @name (only to show it; the connection does not depend on it).
      const profile = await oauth.getProfile(longLived.access_token).catch(() => null);
      const username = typeof profile?.username === 'string' ? profile.username.slice(0, 60) : '';
      step = 'guardar o token (INSTAGRAM_TOKEN_ENCRYPTION_KEY: 32 bytes em base64)';
      const store = createInstagramTokenStore(db, { key: env.INSTAGRAM_TOKEN_ENCRYPTION_KEY });
      const saved = store.save({
        accessToken: longLived.access_token,
        userId: shortLived.user_id,
        expiresIn: longLived.expires_in,
        tokenType: longLived.token_type || shortLived.token_type || 'bearer',
        instagramAccounts: [{ id: String(profile?.user_id || shortLived.user_id), username }],
      });
      return plain(res, 200, `Conta Instagram ${username ? `@${username}` : `ID ${saved.userId}`} ligada com sucesso. Pode fechar esta página e voltar ao painel.`);
    } catch (error) {
      // Meta's error text and the step are shown; authorization codes and tokens never are.
      const why = String(error?.message || 'erro desconhecido').replace(/[A-Za-z0-9_-]{40,}/g, '…').slice(0, 300);
      console.warn(`[instagram] falha no callback OAuth (${step}): ${why}`);
      return plain(res, 502, `Não foi possível concluir a ligação ao Instagram.\n\nPasso: ${step}\nResposta: ${why}\n\nCorrija e volte a iniciar a ligação no painel.`);
    }
  };

  admin.get('/instagram/connect', connect);
  app.get(CALLBACK_PATH, callback);
  return Object.freeze({ connect, callback });
}
