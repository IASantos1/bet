# Instagram API integration (foundation)

This branch adds an OAuth helper and encrypted token-storage primitives for Instagram Login.

## Callback URL

Register this exact URL in the Meta app only after the Express callback is implemented, deployed and verified:

`https://bet62.plus/auth/instagram/callback`

The callback is **not yet mounted**. Do not register or test it as a working endpoint yet.

## Server environment

Set these variables in the hosting provider's secret/environment settings, never in Git:

- `INSTAGRAM_APP_ID`: Instagram App ID from Meta.
- `INSTAGRAM_APP_SECRET`: Instagram App Secret from Meta.
- `INSTAGRAM_REDIRECT_URI`: `https://bet62.plus/auth/instagram/callback`.
- `INSTAGRAM_TOKEN_ENCRYPTION_KEY`: base64 encoding of a cryptographically random 32-byte key.

Generate the encryption key in a trusted terminal with:

```sh
openssl rand -base64 32
```

Store the value only in the hosting provider's secret manager. Back it up securely: if it is lost, stored tokens cannot be decrypted. Never paste it into chat, commit it, or put it in logs.

## Current implementation

- `server/instagram.js`: OAuth URL, state signature and token exchange/refresh helpers.
- `server/instagram-store.js`: AES-256-GCM token encryption and persistence through the existing SQLite `settings` table. Status responses intentionally omit the token.
- `test/instagram.test.js`: OAuth helper tests.
- `test/instagram-store.test.js`: encryption, tamper detection and storage tests.

The storage helper is not yet connected to Express routes. No real token is being collected or stored.

## Remaining integration work

1. Mount an admin-authenticated route to begin OAuth and a public callback with one-time state/replay protection.
2. Exchange the code, obtain the long-lived token, and store it using the encrypted store.
3. Add admin status, refresh and revoke actions without returning secrets.
4. Add publishing only after confirming the connected professional account, media requirements and Meta permissions.
5. Run the full test suite and deploy only from a reviewed pull request.

No production route, publishing action, or database migration is enabled by this foundation.
