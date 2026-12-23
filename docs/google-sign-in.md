# Google sign-in (rj t146u)

> 🟧 **Parkaboo rename (Dec 15):** staging's allow-list now also has `https://parkaboo.expo.app/**` and `https://parkaboo--*.expo.app/**`. Prod needs `https://parkaboo.expo.app/**` and `site_url` `https://parkaboo.expo.app`; the Google web client needs `https://parkaboo.expo.app` as a JavaScript origin and the consent screen renamed. See [parkaboo-rename.md](./parkaboo-rename.md).

## Flow

1. The app calls `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } } })` (or `linkIdentity` for **Link Google**). The client uses `flowType: 'pkce'`, so the URL carries a S256 code challenge and the verifier stays in the app's storage.
2. **Web:** full-page redirect to Supabase → Google → Supabase callback → `https://<host>/oauth-callback?code=…`. The `oauth-callback` route exchanges the code (`exchangeCodeForSession`), removes it from the address bar and routes on: a new account goes to onboarding (`/auth?complete=1`, name prefilled from Google), Link Google goes back to Profile, everyone else to Search.
3. **Android (dev build, preview/production APK):** `expo-web-browser` `openAuthSessionAsync(url, 'wheretopark://oauth-callback')` opens a Custom Tab. Google returns to the Supabase callback, which redirects to `wheretopark://oauth-callback?code=…`. The app exchanges the code. If Android also delivers the deep link to the router, `/oauth-callback` waits for that session: a failure is shown there, and a success leaves it. A code is never exchanged twice. Expo Go is not supported (its `exp://` redirect isn't allow-listed).
4. **Account switching:** before Google sign-in (also from **Add account**) the current session is saved like the phone flow does, so the other accounts stay signed in and switching back is instant. The new session is saved as an account on success.

Code: `src/lib/googleAuth.ts` (start and finish), `src/lib/oauthCallback.ts` (pure URL parsing and error messages, unit tested), `app/oauth-callback.tsx`, `src/stores/authStore.ts` (`signInWithGoogle`, `completeOAuth`), `src/screens/AuthScreen.tsx` (button), `app/profile.tsx` (Link Google).

## Linking design ("link them")

- **Automatic (server, Supabase Auth):** a Google sign-in whose verified email matches an existing account's confirmed email lands in that account.
- **Existing phone accounts:** they have no auth email, and there is no profile email field. They use **Profile → Link Google** while signed in (Supabase manual linking). From then on, Continue with Google opens the same account.
- **Guard (0069, trigger on `auth.identities`):** an OAuth identity is refused when the provider didn't verify its email, when the email belongs to another account (auth email or another account's identity), or when an existing target account (one that already has another sign-in method) holds that email unconfirmed. Since 0070, brand-new Google users pass: GoTrue inserts the identity before it marks their email confirmed. An unverified email typed anywhere can't attract someone else's Google sign-in. This also closes the reported Supabase gap where a manually linked identity with an unverified email becomes an automatic-linking target.
- **Email + password accounts (0071):** staging auto-confirms email sign-ups (no confirmation mail), so their address is unproven. The guard refuses a Google identity onto an account whose `email` identity holds the same address with `identity_data.email_verified` not true (Supabase sets it when a confirmation link is opened; `users.confirmation_sent_at` is no signal, phone OTP sets it too). Without this, signing up with someone's Gmail address and a password would let the Google sign-in for that address land in the attacker's account. Trade-off: the first to register an address with a password blocks its Google sign-in until confirmation mails are on. Signing up with a password for an address that is already a Google account gets 'User already registered'.
- **Profile for new Google users:** Google name (confirmed in onboarding) and picture (`profiles.avatar_url`). No phone: `profiles.phone` is optional and nothing requires it.

Tests: `supabase/tests/google_sign_in.sql` (simulated GoTrue rows), `src/lib/oauthCallback.test.ts`.

## Configuration

Staging (`ckspplijrygjlencrduw`), set through the Management API `config/auth`:

- `external_google_enabled = true`
- `external_google_client_id` = the web client, then the Android client
- `external_google_secret` = the web client secret (never committed; kept on the dev box only)
- `uri_allow_list` += `wheretopark://**`, `https://where-to-park.expo.app/**`, `https://where-to-park--*.expo.app/**`, `http://localhost:19006/**`. A replacement for the public site also needs `https://<host>/**` here. The host list and the other steps are in [eas-build.md](eas-build.md) under Replacing the web address.
- `security_manual_linking_enabled = true` (Link Google)
- Email + password (rj): `external_email_enabled = true`, `mailer_autoconfirm = true` (no confirmation mail), `password_min_length = 8`, `external_phone_enabled = false` (phone sign-in off; existing sessions keep refreshing)
- 🟧 Forgot password (PAD-8): no config change. The reset link's `redirect_to` (`wheretopark://reset-password`, `https://where-to-park.expo.app/reset-password`) is covered by the allow-list above. Recovery template subject 'Reset your password' uses `{{ .ConfirmationURL }}` (PKCE: same device). For links that work on any device, change the link to `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery` (the app accepts both). Leave Auth's SMTP fields empty. Mail is the `email_delivery` row and the `send-email` hook. Staging is Gmail SMTP, the row is on, and the Send Email hook is connected. Setup and the production steps are in [email-delivery.md](./email-delivery.md). The Auth email rate limit still applies (`rate_limit_email_sent`, 2/hour on staging until it is raised).

Prod checklist (not done):

1. Apply migration 0069.
2. Make the same config/auth change on prod; the prod callback is already a redirect URI on the web client.
3. Set `site_url` to `https://where-to-park.expo.app` (staging still has `http://localhost:3000`; it's only used when a redirect isn't allow-listed).
4. 🟧 Forgot password: follow [email-delivery.md](./email-delivery.md). Leave Auth's SMTP fields empty. Deploy `send-email`, fill `email_delivery`, add the Send Email hook, set `SEND_EMAIL_HOOK_SECRET`, and raise `rate_limit_email_sent`. Copy the Recovery template.
5. Publish the OAuth consent screen (Testing → In production). While it's in Testing, only listed test users can sign in. The `email profile` scopes are non-sensitive, so no Google verification is needed beyond branding.

Android: the browser flow uses the **web** client. The Android OAuth client (package + SHA-1) is only needed for a future native Google Sign-In (`signInWithIdToken`), and then each signing key's SHA-1 (preview and the Play app-signing key) needs its own client entry. 🟧 Android package: `com.thebadcompany.wheretopark` (renamed from `com.wheretopark.app`), so an Android client needs that package name. The `wheretopark` scheme is already in `app.json`. Any APK built after this change includes it; `expo-web-browser` is already a dependency.
