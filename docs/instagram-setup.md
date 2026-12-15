# Instagram API integration (foundation)

This branch adds a small OAuth foundation for the Instagram API with Instagram Login.

## Callback URL

Use this exact callback URL in the Meta app only after the application routes are mounted and deployed:

`https://bet62.plus/auth/instagram/callback`

The current commit adds the OAuth URL/token-exchange helper and tests. It does **not** yet expose the callback route or connect the helper to the Express application. Do not register the callback in Meta or expect it to work until that wiring is completed and deployed.

## Server environment

Set these variables in the hosting provider's secret/environment settings, never in Git:

- `INSTAGRAM_APP_ID`: Instagram App ID from Meta.
- `INSTAGRAM_APP_SECRET`: Instagram App Secret from Meta.
- `INSTAGRAM_REDIRECT_URI`: `https://bet62.plus/auth/instagram/callback`.

Do not put access tokens, app secrets, or authorization codes in source control, chat, logs, or screenshots.

## Permissions

The initial publishing scope list is intentionally limited to:

- `instagram_business_basic`
- `instagram_business_content_publish`

Messaging, comments, insights, and other permissions should only be added if the product actually needs them and Meta approves them.

## Remaining integration work

1. Mount an admin-authenticated route to begin OAuth.
2. Mount the public callback route with one-time state validation.
3. Exchange the code and store tokens encrypted at rest (using the hosting secret/key management and persistent database).
4. Add a status/revoke action for administrators.
5. Add publishing endpoints only after confirming the connected Instagram professional account and Meta app permissions.
6. Run the full test suite and deploy from a reviewed pull request.

No production route, publishing action, or database migration is enabled by this foundation commit.
