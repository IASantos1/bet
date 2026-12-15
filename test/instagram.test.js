import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInstagramOAuth,
  createInstagramState,
  verifyInstagramState,
} from '../server/instagram.js';

const config = {
  appId: '123456789',
  appSecret: 'test-secret',
  configId: '1844920070152054',
  redirectUri: 'https://bet62.plus/auth/instagram/callback',
};

test('Unified Login builds the Facebook dialog URL with config_id and signed state', () => {
  const oauth = createInstagramOAuth(config);
  const url = new URL(oauth.authorizationUrl({ state: 'signed-state' }));
  assert.equal(url.origin + url.pathname, 'https://www.facebook.com/dialog/oauth');
  assert.equal(url.searchParams.get('client_id'), config.appId);
  assert.equal(url.searchParams.get('config_id'), config.configId);
  assert.equal(url.searchParams.get('redirect_uri'), config.redirectUri);
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('display'), 'popup');
  assert.equal(url.searchParams.get('prompt'), 'login');
  assert.equal(url.searchParams.get('state'), 'signed-state');
  assert.equal(url.searchParams.has('scope'), false);
});

test('Unified Login requires configuration ID and HTTPS callback', () => {
  assert.throws(() => createInstagramOAuth({ ...config, configId: '' }), /INSTAGRAM_CONFIG_ID/);
  assert.throws(() => createInstagramOAuth({ ...config, appSecret: '' }), /INSTAGRAM_APP_SECRET/);
  assert.throws(() => createInstagramOAuth({ ...config, redirectUri: 'http://bet62.plus/callback' }), /HTTPS/);
});

test('Instagram state is signed, time-limited, and rejects tampering', () => {
  const now = 1_800_000_000_000;
  const state = createInstagramState('test-secret', now);
  assert.equal(verifyInstagramState(state, 'test-secret', { now }), true);
  assert.equal(verifyInstagramState(state, 'wrong-secret', { now }), false);
  assert.equal(verifyInstagramState(`${state}x`, 'test-secret', { now }), false);
  assert.equal(verifyInstagramState(state, 'test-secret', { now: now + 11 * 60_000 }), false);
});

test('Unified Login exchanges code using Meta Graph OAuth endpoint', async () => {
  let requested;
  const oauth = createInstagramOAuth({
    ...config,
    fetchImpl: async (url) => {
      requested = new URL(String(url));
      return { ok: true, text: async () => JSON.stringify({ access_token: 'redacted-token', token_type: 'bearer' }) };
    },
  });
  const result = await oauth.exchangeCode('authorization-code');
  assert.equal(result.access_token, 'redacted-token');
  assert.equal(requested.origin + requested.pathname, 'https://graph.facebook.com/v27.0/oauth/access_token');
  assert.equal(requested.searchParams.get('client_id'), config.appId);
  assert.equal(requested.searchParams.get('client_secret'), config.appSecret);
  assert.equal(requested.searchParams.get('redirect_uri'), config.redirectUri);
  assert.equal(requested.searchParams.get('code'), 'authorization-code');
});

test('Unified Login retrieves the client business and assigned Instagram accounts', async () => {
  const calls = [];
  const oauth = createInstagramOAuth({
    ...config,
    fetchImpl: async (url) => {
      const parsed = new URL(String(url));
      calls.push(parsed.pathname);
      // As Meta sends it: the 17-digit Instagram id a bare JSON number.
      const payload = parsed.pathname.endsWith('/me')
        ? '{"client_business_id":"business-1"}'
        : '{"data":[{"id":17841400008460056,"username":"bet62_"}]}';
      return { ok: true, text: async () => payload };
    },
  });
  const assets = await oauth.getConnectedAssets('redacted-token');
  assert.equal(assets.clientBusinessId, 'business-1');
  assert.deepEqual(assets.instagramAccounts, [{ id: '17841400008460056', username: 'bet62_' }]); // every digit kept
  assert.equal(calls.length, 2);
});

test('Unified Login callback: a refused exchange shows the step and Meta\'s message (no code, no secret)', async () => {
  const { openDb } = await import('../server/db.js');
  const { mountInstagramRoutes } = await import('../server/instagram-routes.js');
  const db = openDb(':memory:');
  const env = {
    INSTAGRAM_APP_ID: 'meta-app-1', INSTAGRAM_APP_SECRET: 'meta-secret-1', INSTAGRAM_CONFIG_ID: '1234567890123456',
    INSTAGRAM_REDIRECT_URI: 'https://bet62.plus/auth/instagram/callback',
    INSTAGRAM_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  };
  const fetchImpl = async () => ({ ok: false, text: async () => JSON.stringify({ error: { message: 'Error validating verification code. Please make sure your redirect_uri is identical', type: 'OAuthException', code: 100 } }) });
  const routes = {};
  mountInstagramRoutes({ app: { get: (p, h) => { routes[p] = h; } }, admin: { get: (p, h) => { routes[`admin${p}`] = h; }, post: (p, h) => { routes[`admin POST ${p}`] = h; } }, db, env, fetchImpl });
  const res = () => { const r = {}; r.status = (c) => { r.code = c; return r; }; r.type = () => r; r.send = (b) => { r.body = b; return r; }; r.redirect = (c, u) => { r.location = u; return r; }; return r; };
  const start = res();
  routes['admin/instagram/connect']({}, start, (e) => { throw e; });
  const auth = new URL(start.location);
  assert.equal(auth.origin + auth.pathname, 'https://www.facebook.com/dialog/oauth');
  assert.equal(auth.searchParams.get('client_id'), 'meta-app-1');
  assert.equal(auth.searchParams.get('config_id'), '1234567890123456');
  const done = res();
  await routes['/auth/instagram/callback']({ query: { state: auth.searchParams.get('state'), code: 'secret-code-xyz' } }, done);
  assert.equal(done.code, 502);
  assert.match(done.body, /troca do código pelo token/);
  assert.match(done.body, /redirect_uri is identical/);
  assert.ok(!done.body.includes('secret-code-xyz') && !done.body.includes('meta-secret-1'));
  db.close();
});

test('Testar ligação: a real read at Meta with the stored token — ok with the @account, or Meta\'s refusal (never the token)', async () => {
  const { openDb } = await import('../server/db.js');
  const { mountInstagramRoutes } = await import('../server/instagram-routes.js');
  const { createInstagramTokenStore } = await import('../server/instagram-store.js');
  const db = openDb(':memory:');
  const env = {
    INSTAGRAM_APP_ID: 'meta-app-1', INSTAGRAM_APP_SECRET: 'meta-secret-1', INSTAGRAM_CONFIG_ID: '1234567890123456',
    INSTAGRAM_REDIRECT_URI: 'https://bet62.plus/auth/instagram/callback',
    INSTAGRAM_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  };
  let refuse = false;
  const fetchImpl = async (url) => {
    const u = new URL(String(url));
    assert.equal(u.searchParams.get('access_token'), 'stored-token');
    if (refuse) return { ok: false, text: async () => '{"error":{"message":"Error validating access token: The session has been invalidated","code":190}}' };
    return { ok: true, text: async () => (u.pathname.endsWith('/me') ? '{"client_business_id":"b1"}' : '{"data":[{"id":17841400008460056,"username":"bet62_"}]}') };
  };
  const routes = {};
  mountInstagramRoutes({ app: { get: (p, h) => { routes[p] = h; } }, admin: { get: (p, h) => { routes[`admin${p}`] = h; }, post: (p, h) => { routes[`admin POST ${p}`] = h; } }, db, env, fetchImpl });
  const call = async () => { let out; await routes['admin POST /instagram/test']({}, { json: (b) => { out = b; } }); return out; };
  assert.deepEqual(await call(), { ok: false, reason: 'Ainda não há conta ligada.' });
  createInstagramTokenStore(db, { key: env.INSTAGRAM_TOKEN_ENCRYPTION_KEY }).save({ accessToken: 'stored-token', userId: '17841400008460056' });
  const ok = await call();
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.accounts, [{ id: '17841400008460056', username: 'bet62_' }]);
  refuse = true;
  const bad = await call();
  assert.equal(bad.ok, false);
  assert.match(bad.reason, /session has been invalidated/);
  assert.ok(!JSON.stringify(bad).includes('stored-token'));
  db.close();
});
