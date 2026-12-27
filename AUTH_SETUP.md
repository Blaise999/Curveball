# Curveball splash, accounts, and wallets

This update adds an X-style full-screen first encounter, Google/GitHub sign-in, email code sign-in and account creation, existing wallet sign-in, and persistent sessions. No contract redeployment is required for this update.

## How it works

- New visitors see the splash before the app. Public `/u/username` links remain public.
- Create account uses an email verification code. Sign in uses the same code flow for an existing email account. Google/GitHub create or open the provider identity.
- Google/email users can browse immediately. `/profile` guides them to connect a wallet and sign a free ownership message, then save their name, handle, avatar and privacy settings.
- The linked wallet's existing profile, NFT collection, activity and connections are retained. Provider name prefills the new profile editor; email stays private.
- One primary wallet per provider account, one provider account per wallet per app scope. Linking another person's wallet requires their signature. A wallet already linked elsewhere is rejected; no automatic merging by email or wallet connection.
- A wallet-only user can continue using the original profile. To add Google/email, sign out, sign in with that provider, then connect and sign with the original wallet.
- Switching the extension's active wallet does not change your signed-in profile. Transactions use the active wallet; sign out to use another profile. Wallet replacement/unlinking is deliberately not offered in this release.
- Sign-in lasts 30 days. Random opaque session tokens live in HttpOnly, SameSite cookies, Secure on HTTPS; only their hashes are stored in Postgres. They expire and are deleted on logout. No bearer credentials are stored in localStorage. The optional localStorage guest preference only dismisses the splash and grants no permissions.
- Wagmi reconnects an authorized wallet where supported. A locked wallet, revoked permission or cleared browser storage still requires reconnection. Every transaction still needs wallet approval. A sign-in token cannot sign transactions.
- Wallet connection alone is not authentication. Profile/social APIs enforce the signed server session; the splash is a UI entry point, not an authorization barrier.

## 1. Update the existing project

Back up your current project. Use this ZIP's source, keeping your own `launchpad/.env`, `web/.env.local`, contract addresses and deployment records. Do not overwrite them with example placeholders. Stop the dev server before replacing files.

In PowerShell:

```powershell
cd "C:\Users\user\Desktop\curveball (1)\launchpad\web"
npm install
```

This installs the added `@supabase/supabase-js` dependency in the web project. It does not need Ganache.

## 2. Add these variables to web/.env.local

```env
# Exact app address, no path. Use HTTPS for production.
APP_ORIGIN=http://localhost:3000
# Supabase project URL and public anon key from your existing project's API settings.
# These are read server-side. Never put a service-role key here.
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
AUTH_GOOGLE_ENABLED=false
AUTH_GITHUB_ENABLED=false
```

Keep `DATABASE_URL` and your existing chain, RPC, Pinata and deployed-contract variables. Supabase Auth does not replace the SQL connection. No Google secret belongs in the browser or `NEXT_PUBLIC_*`.

Get the project URL/anon key at [Supabase dashboard](https://supabase.com/dashboard), in your project's API settings. Use the public **anon** key; the app does not require a service-role key.

## 3. Apply the database additions

With your existing DATABASE_URL configured:

```powershell
npm run db:migrate
```

The repeatable `web/db/schema.sql` adds cb_accounts, cb_account_sessions, cb_account_wallets, and auth_account_id on cb_challenges. Existing wallet profiles remain untouched. If you prefer SQL Editor, run the full updated schema there once. There are no client RLS policies on the private account tables; the backend uses the database role.

## 4. Enable email codes

Open Supabase > Authentication > Sign In / Providers. Enable Email.

In Authentication > Email Templates, replace the Magic Link body with:

```html
<h2>Your Curveball sign-in code</h2>
<p>Enter this code in Curveball: <strong>{{ .Token }}</strong></p>
<p>If you did not request it, ignore this email.</p>
```

Also include `{{ .Token }}` in the Confirm signup template for new-user verification. Use the same content above. Configure an OTP expiry such as 10 minutes.

In Authentication > URL Configuration, set Site URL to `http://localhost:3000`, and allow `http://localhost:3000/auth/callback`. Add your exact HTTPS production origin and `/auth/callback` when deploying. Keep APP_ORIGIN stable: existing social scope includes that origin and chain; changing it creates a different namespace.

For actual public onboarding, configure **custom SMTP** in Supabase. Its default mail sender is restricted and is not a production delivery service. Use a verified sending domain through your email provider (for example Resend), and configure that provider's SMTP values in Supabase. No Resend API key is used by this code. See [Supabase SMTP setup](https://supabase.com/docs/guides/auth/auth-smtp) and [email code documentation](https://supabase.com/docs/guides/auth/auth-email-passwordless).

## 5. Enable Google

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview). Select/create a Google Cloud project.
2. Configure Branding, Audience and Clients for a web application. If in Testing, add your own Google email as a test user.
3. In Supabase > Authentication > Sign In / Providers > Google, copy the provider callback URL. It looks like `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`.
4. Add that **Supabase callback** to Google's Authorized redirect URIs. Your app's `/auth/callback` belongs in Supabase's redirect allowlist, not in this Google field.
5. Paste Google's Client ID and Client Secret into the Supabase Google provider settings and enable it.
6. Set `AUTH_GOOGLE_ENABLED=true` in web/.env.local and restart the dev server. Complete Google's production publishing requirements before opening sign-in to everyone.

[Official Google setup with Supabase](https://supabase.com/docs/guides/auth/social-login/auth-google).

## 6. Optional GitHub sign-in

Create an OAuth App in [GitHub developer settings](https://github.com/settings/developers). Use the Supabase provider callback URL as its Authorization callback URL. Add its Client ID/secret to Supabase's GitHub provider and enable it. Set `AUTH_GITHUB_ENABLED=true`. Leave false to hide the button.

## 7. Run and check

```powershell
npm run dev
```

- In a private window visit `/`: splash, no sidebar or landing-page sections.
- Create account: request email code, enter it, land at `/profile`.
- Connect wallet, sign the message, save profile. Existing wallet profile should load immediately when already present.
- Reload and close/reopen the browser: valid cookies skip the splash without a fresh sign-in signature.
- Disconnect the wallet: your account/profile session remains; reconnect only when you need transactions.
- Sign out: server session revoked; splash returns. Old session tokens must fail protected requests.
- Try a wallet already linked to a different account: expect a conflict, never a merge.
- Google callback cancellation or expired code returns to `/welcome` with an error and retry option.

## Deployment and operational limits

Set the same variables on your web host, using your exact HTTPS APP_ORIGIN. Add that callback to Supabase first. Restart/redeploy after changing provider flags. The provider buttons stay unavailable until configured.

Server sessions are independently valid for up to 30 days. Disabling/deleting a Supabase identity does not itself revoke previously issued Curveball cookies. To suspend a user immediately, delete their cb_account_sessions rows; provider-account deletion/ban synchronization is not implemented. Logouts revoke the current browser session, not every device.

Live Google/GitHub login and email delivery require your external accounts/configuration. They cannot be validated without those credentials. Local tests validate migration, wallet-link conflicts, scope boundaries, session expiry/revocation queries and existing social permissions; browser checks use mocked identity responses to exercise the UI. No real account or contract transaction was created during these checks.
