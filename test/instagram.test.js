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
      return { ok: true, json: async () => ({ access_token: 'redacted-token', user_id: 42 }) };
    },
  });
  const result = await oauth.exchangeCode('authorization-code');
  assert.equal(result.user_id, 42);
  assert.equal(request.url, 'https://api.instagram.com/oauth/access_token');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.body.get('client_secret'), config.appSecret);
  assert.equal(request.options.body.get('code'), 'authorization-code');
});
