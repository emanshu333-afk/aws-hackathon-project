# Google sign-in

Password login remains unchanged. Google login is optional and disabled until the backend has GOOGLE_CLIENT_ID. The client ID is public; it is not an API key or client secret.

## Account-owner setup

In Google Cloud, configure Google Auth Platform branding, audience and a Web application OAuth client. Add the exact frontend JavaScript origins (for example http://localhost:5173 and the deployed HTTPS origin). Configure test users if the consent application is in testing. Use the same client ID in the backend environment; restart the backend. This JavaScript callback integration does not need a client secret, Gmail access, Drive access or a paid AI API.

## Frontend task

1. Fetch /api/v1/auth/google/config. Show the button only when enabled.
2. Load the official Google Identity Services script from https://accounts.google.com/gsi/client. Initialize with the returned clientId and a JavaScript callback, then render Google's official sign-in button. Do not enable automatic sign-in as a default.
3. In the callback POST JSON `{credential: response.credential}` to /api/v1/auth/google with credentials included and X-Requested-With: tech4society. Use the existing API client and error handling. Do not log or persist the Google token. Do not use Google's form-post redirect mode with this endpoint.
4. Handle the returned user/accessToken/expiresIn exactly as password login. Refresh/logout use the existing routes. Clear private state on logout.
5. On ACCOUNT_LINK_REQUIRED, offer password login. Never silently link accounts. On 401 request another sign-in; on 503 leave password login available. No automatic retries that repeatedly create sessions.
6. Test real consent, popup cancellation, wrong origin, refresh, logout and existing-email collision once the OAuth client is configured. Backend tests use generated RSA signatures and synthetic accounts, not a live Google account.

The backend verifies Google signature, audience, issuer, expiry and verified email, then identifies the account by Google's stable subject. Same-email accounts are not merged. New Google accounts receive a random inaccessible password hash; setting a password for these accounts and linking existing accounts are separate future features.

Reference: https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
