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
      return { ok: true, json: async () => ({ access_token: 'redacted-token', token_type: 'bearer' }) };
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
      const payload = parsed.pathname.endsWith('/me')
        ? { client_business_id: 'business-1' }
        : { data: [{ id: 'ig-1', username: 'bet62_' }] };
      return { ok: true, json: async () => payload };
    },
  });
  const assets = await oauth.getConnectedAssets('redacted-token');
  assert.equal(assets.clientBusinessId, 'business-1');
  assert.deepEqual(assets.instagramAccounts, [{ id: 'ig-1', username: 'bet62_' }]);
  assert.equal(calls.length, 2);
});
