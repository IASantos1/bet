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
    configId: env.INSTAGRAM_CONFIG_ID,
    redirectUri: env.INSTAGRAM_REDIRECT_URI,
    fetchImpl,
  });
}

function plain(res, status, message) {
  return res.status(status).type('text/plain; charset=utf-8').send(message);
}

export function mountInstagramRoutes({
  app,
  admin,
  db,
  env = process.env,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
} = {}) {
  if (!app?.get || !admin?.get || !admin?.post || !db) throw new Error('Instagram routes precisam de app, admin e db.');

  // Which INSTAGRAM_* settings are missing (names only, never values).
  const missing = () => ['INSTAGRAM_APP_ID', 'INSTAGRAM_APP_SECRET', 'INSTAGRAM_CONFIG_ID', 'INSTAGRAM_REDIRECT_URI', 'INSTAGRAM_TOKEN_ENCRYPTION_KEY']
    .filter((k) => typeof env[k] !== 'string' || !env[k].trim());

  const connect = (_req, res) => {
    const gaps = missing();
    if (gaps.length) return plain(res, 500, `Ligação ao Instagram: faltam variáveis no Railway: ${gaps.join(', ')}.`);
    try {
      const oauth = oauthFromEnv(env, fetchImpl);
      const state = createInstagramState(env.INSTAGRAM_APP_SECRET, now());
      setSetting(db, PENDING_STATE_KEY, {
        digest: stateDigest(state).toString('hex'),
        expiresAt: new Date(now() + 10 * 60_000).toISOString(),
      });
      return res.redirect(302, oauth.authorizationUrl({ state }));
    } catch (error) {
      return plain(res, 500, `Ligação ao Instagram: ${String(error?.message || 'configuração inválida').slice(0, 200)}`);
    }
  };

  // The technical panel's Instagram card: what is configured (names only), the connected account and the exact
  // redirect URI to register at Meta.
  const status = (_req, res) => {
    let connection = { connected: false };
    try { connection = createInstagramTokenStore(db, { key: env.INSTAGRAM_TOKEN_ENCRYPTION_KEY }).status(); } catch { /* key missing / invalid */ }
    return res.json({
      missing: missing(),
      redirectUri: env.INSTAGRAM_REDIRECT_URI || null,
      connected: !!connection.connected,
      accounts: (connection.instagramAccounts || []).map((a) => ({ id: a.id, username: a.username })),
      updatedAt: connection.updatedAt || null,
      expiresAt: connection.expiresAt || null,
    });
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
      step = 'troca do código pelo token (ID do aplicativo / chave secreta / URI de redirecionamento)';
      const tokenData = await oauth.exchangeCode(code);
      if (!tokenData.access_token) throw new Error('A Meta não devolveu um token de acesso.');
      step = 'contas do Instagram autorizadas (a configuração tem de incluir a conta do Instagram)';
      const assets = await oauth.getConnectedAssets(tokenData.access_token);
      step = 'guardar o token (INSTAGRAM_TOKEN_ENCRYPTION_KEY: 32 bytes em base64)';
      const primaryAccount = assets.instagramAccounts[0];
      const store = createInstagramTokenStore(db, { key: env.INSTAGRAM_TOKEN_ENCRYPTION_KEY });
      const saved = store.save({
        accessToken: tokenData.access_token,
        userId: primaryAccount.id,
        tokenType: 'business_integration_system_user',
        clientBusinessId: assets.clientBusinessId,
        instagramAccounts: assets.instagramAccounts,
        configId: env.INSTAGRAM_CONFIG_ID,
        expiresIn: tokenData.expires_in,
      });
      return plain(res, 200, `Conta Instagram @${primaryAccount.username || primaryAccount.id} ligada com sucesso. Pode fechar esta página e voltar ao painel.`);
    } catch (error) {
      const why = String(error?.message || 'erro desconhecido').replace(/[A-Za-z0-9_-]{40,}/g, '…').slice(0, 300);
      console.warn(`[instagram] falha no callback OAuth (${step}): ${why}`);
      return plain(res, 502, `Não foi possível concluir a ligação ao Instagram.\n\nPasso: ${step}\nResposta: ${why}\n\nCorrija e volte a iniciar a ligação no painel.`);
    }
  };

  // "Testar ligação": a real read at Meta with the stored token (the authorized business and its Instagram
  // accounts). Publishes nothing; the token never leaves the server.
  const test = async (_req, res) => {
    let saved;
    try { saved = createInstagramTokenStore(db, { key: env.INSTAGRAM_TOKEN_ENCRYPTION_KEY }).read(); } catch {
      return res.json({ ok: false, reason: 'Não foi possível ler o token guardado (INSTAGRAM_TOKEN_ENCRYPTION_KEY mudou ou está em falta). Ligue de novo.' });
    }
    if (!saved?.accessToken) return res.json({ ok: false, reason: 'Ainda não há conta ligada.' });
    try {
      const assets = await oauthFromEnv(env, fetchImpl).getConnectedAssets(saved.accessToken);
      return res.json({ ok: true, accounts: assets.instagramAccounts, checkedAt: new Date(now()).toISOString() });
    } catch (error) {
      const why = String(error?.message || 'erro desconhecido').replace(/[A-Za-z0-9_-]{40,}/g, '…').slice(0, 300);
      console.warn(`[instagram] teste da ligação falhou: ${why}`);
      return res.json({ ok: false, reason: `A Meta recusou: ${why}` });
    }
  };

  admin.get('/instagram/connect', connect);
  admin.post('/instagram/test', test);
  admin.get('/instagram/status', status);
  app.get(CALLBACK_PATH, callback);
  return Object.freeze({ connect, callback, status, test });
}
