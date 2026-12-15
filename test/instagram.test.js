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
  redirectUri: 'https://bet62.plus/auth/instagram/callback',
};

test('Instagram OAuth builds the authorization URL with the configured callback and scopes', () => {
  const oauth = createInstagramOAuth(config);
  const url = new URL(oauth.authorizationUrl({ state: 'signed-state' }));
  assert.equal(url.origin + url.pathname, 'https://www.instagram.com/oauth/authorize');
  assert.equal(url.searchParams.get('client_id'), config.appId);
  assert.equal(url.searchParams.get('redirect_uri'), config.redirectUri);
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.match(url.searchParams.get('scope'), /instagram_business_content_publish/);
  assert.equal(url.searchParams.get('state'), 'signed-state');
});

test('Instagram OAuth rejects missing credentials and non-HTTPS callbacks', () => {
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

test('Instagram token exchange sends credentials in a form body, not the URL', async () => {
  let request;
  const oauth = createInstagramOAuth({
    ...config,
    fetchImpl: async (url, options) => {
      request = { url: String(url), options };
      return { ok: true, text: async () => JSON.stringify({ access_token: 'redacted-token', user_id: 42 }) };
    },
  });
  const result = await oauth.exchangeCode('authorization-code');
  assert.equal(result.user_id, '42'); // ids kept as text (17-digit Instagram ids)
  assert.equal(request.url, 'https://api.instagram.com/oauth/access_token');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.body.get('client_secret'), config.appSecret);
  assert.equal(request.options.body.get('code'), 'authorization-code');
});

test('Instagram Login callback: code → long-lived token → @username, token stored encrypted', async () => {
  const { openDb } = await import('../server/db.js');
  const { mountInstagramRoutes } = await import('../server/instagram-routes.js');
  const { createInstagramTokenStore } = await import('../server/instagram-store.js');
  const db = openDb(':memory:');
  const env = {
    INSTAGRAM_APP_ID: 'ig-app-1', INSTAGRAM_APP_SECRET: 'ig-secret-1',
    INSTAGRAM_REDIRECT_URI: 'https://bet62.plus/auth/instagram/callback',
    INSTAGRAM_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  };
  const calls = [];
  const fetchImpl = async (url, init) => {
    const u = new URL(url); calls.push(u.origin + u.pathname);
    const json = (body) => ({ ok: true, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
    if (u.pathname === '/oauth/access_token') {
      assert.equal(init.body.get('client_id'), 'ig-app-1');
      assert.equal(init.body.get('redirect_uri'), env.INSTAGRAM_REDIRECT_URI);
      // As Meta sends it: wrapped in data[], the 17-digit id a bare JSON number.
      return json('{"data":[{"access_token":"short","user_id":17841400008460056,"permissions":"instagram_business_basic,instagram_business_content_publish"}]}');
    }
    if (u.pathname === '/access_token') return json({ access_token: 'long-token', token_type: 'bearer', expires_in: 5_184_000 });
    if (u.pathname === '/me') return json('{"user_id":"17841400008460056","username":"bet62oficial"}');
    throw new Error(`unexpected ${url}`);
  };
  const routes = {};
  const app = { get: (p, h) => { routes[p] = h; } };
  const admin = { get: (p, h) => { routes[`admin${p}`] = h; } };
  mountInstagramRoutes({ app, admin, db, env, fetchImpl });
  const res = () => { const r = { headers: {} }; r.status = (s) => { r.code = s; return r; }; r.type = () => r; r.send = (b) => { r.body = b; return r; }; r.redirect = (s, u) => { r.code = s; r.location = u; return r; }; return r; };
  const start = res();
  routes['admin/instagram/connect']({}, start, (e) => { throw e; });
  const auth = new URL(start.location);
  assert.equal(auth.origin + auth.pathname, 'https://www.instagram.com/oauth/authorize');
  assert.equal(auth.searchParams.get('client_id'), 'ig-app-1');
  const done = res();
  await routes['/auth/instagram/callback']({ query: { state: auth.searchParams.get('state'), code: 'abc' } }, done);
  assert.equal(done.code, 200);
  assert.match(done.body, /@bet62oficial ligada/);
  const saved = createInstagramTokenStore(db, { key: env.INSTAGRAM_TOKEN_ENCRYPTION_KEY }).read();
  assert.equal(saved.accessToken, 'long-token');
  assert.equal(saved.userId, '17841400008460056');
  assert.equal(saved.instagramAccounts[0].username, 'bet62oficial');
  assert.ok(!JSON.stringify(db.prepare("SELECT value FROM settings WHERE key = 'instagram.connection.v1'").get() || {}).includes('long-token'));
  db.close();
});

test('Instagram Login callback: a refused exchange shows the step and Meta\'s message (no code, no token)', async () => {
  const { openDb } = await import('../server/db.js');
  const { mountInstagramRoutes } = await import('../server/instagram-routes.js');
  const db = openDb(':memory:');
  const env = {
    INSTAGRAM_APP_ID: 'ig-app-1', INSTAGRAM_APP_SECRET: 'ig-secret-1',
    INSTAGRAM_REDIRECT_URI: 'https://bet62.plus/auth/instagram/callback',
    INSTAGRAM_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  };
  const fetchImpl = async () => ({ ok: false, text: async () => JSON.stringify({ error_type: 'OAuthException', code: 400, error_message: 'Invalid platform app' }) });
  const routes = {};
  mountInstagramRoutes({ app: { get: (p, h) => { routes[p] = h; } }, admin: { get: (p, h) => { routes[`admin${p}`] = h; } }, db, env, fetchImpl });
  const res = () => { const r = {}; r.status = (c) => { r.code = c; return r; }; r.type = () => r; r.send = (b) => { r.body = b; return r; }; r.redirect = (c, u) => { r.location = u; return r; }; return r; };
  const start = res();
  routes['admin/instagram/connect']({}, start, (e) => { throw e; });
  const done = res();
  await routes['/auth/instagram/callback']({ query: { state: new URL(start.location).searchParams.get('state'), code: 'secret-code-xyz' } }, done);
  assert.equal(done.code, 502);
  assert.match(done.body, /troca do código pelo token/);
  assert.match(done.body, /Invalid platform app/);
  assert.ok(!done.body.includes('secret-code-xyz') && !done.body.includes('ig-secret-1'));
  db.close();
});
