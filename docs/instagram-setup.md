# Instagram API integration

This branch implements the first server-side OAuth callback for Instagram Login.

## Exact Meta callback URL

Register this exact URL in the Meta app after the change has been reviewed and deployed:

`https://bet62.plus/auth/instagram/callback`

The application route is mounted at `/auth/instagram/callback`. The admin-only flow begins at `/api/admin/instagram/connect`.

## OAuth flow now implemented

1. An authenticated administrator opens `/api/admin/instagram/connect`.
2. The server creates a signed, ten-minute state value and stores its SHA-256 digest in the existing settings table.
3. The browser is redirected to Instagram authorization with the configured callback URL and publishing scopes.
4. Meta redirects to `/auth/instagram/callback`. The server verifies the signature, expiry and exact pending digest, then consumes the state before exchanging any code.
5. The authorization code is exchanged for a short-lived token, then for a long-lived token.
6. The long-lived token is encrypted with AES-256-GCM and saved through the existing SQLite settings store. The callback never returns the token.

The pending-state record is single-use. Starting a new connection replaces any previous pending attempt.

## Required server secrets

Configure these in the hosting provider's secret/environment settings; never commit or paste them into chat:

- `INSTAGRAM_APP_ID`: the **Instagram app ID** (Meta App Dashboard → Instagram → API setup with Instagram login).
  It is NOT the Meta/Facebook App ID shown at the top of the dashboard: that one gives
  "Invalid Request: Request parameters are invalid: Invalid platform app".
- `INSTAGRAM_APP_SECRET`: the **Instagram app secret** from the same page (not the Facebook app secret).

`INSTAGRAM_CONFIG_ID` is not used (it belongs to Facebook Login for Business); it can be removed.
Register the callback URL in Instagram → API setup with Instagram login → Business login settings →
OAuth redirect URIs (not in Facebook Login's settings).
- `INSTAGRAM_REDIRECT_URI`: exactly `https://bet62.plus/auth/instagram/callback`.
- `INSTAGRAM_TOKEN_ENCRYPTION_KEY`: base64 encoding of a cryptographically random 32-byte key.

Generate the encryption key in a trusted terminal:

```sh
openssl rand -base64 32
```

Store it only in the hosting provider's secret manager. Back it up securely: if lost, stored tokens cannot be decrypted. Never paste it into chat, commit it, or put it in logs.

## Important deployment and Meta setup notes

- The callback code is committed to this feature branch; it is not live on bet62.plus until the pull request is reviewed, merged and deployed.
- Do not register or test the callback against production until the route is deployed and all four environment variables are configured.
- The Meta app must have the Instagram Login use case and the requested scopes enabled. Meta may require app review or business verification before non-role accounts can authorize or publish.
- The server's database must be persistent across deploys so the encrypted token survives restarts.
- No publishing endpoint, scheduled publishing, refresh/revocation administration, or frontend connection button is included yet.
- Run the full test suite in the project's supported Node.js environment before deployment.
