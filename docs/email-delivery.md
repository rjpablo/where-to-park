# Auth email delivery

> 🟧 **Parkaboo rename (Dec 15):** migration `20241029000112_parkaboo_email_from_name.sql` sets the sender name to Parkaboo (applied on staging; send-email redeployed on staging). Prod: apply 0112 and redeploy send-email. See [parkaboo-rename.md](./parkaboo-rename.md).

How reset and verification mail is sent, and how to turn the same setup on for production (`pvxtdvyrqviuhhclbije`). Staging (`ckspplijrygjlencrduw`) already has this. Do production only when you say so.

Secrets stay out of this file and out of chat. The hook secret and the mailbox password (or Resend API key) live in the Supabase project and in your password manager.

## How it works

Supabase Auth does not use its built-in mailer once the Send Email hook is on. Auth calls the `send-email` Edge Function. The function reads one row, `public.email_delivery` (`id = 'default'`), and sends through whatever that row says.

- `provider = 'resend'` posts to `https://api.resend.com/emails`. The row's `secret` is the Resend API key. It is sent as a Bearer token, never in the message body.
- `provider = 'smtp'` connects to `smtp_host` / `smtp_port` as `smtp_username`, with `secret` as the password. Port 465 uses TLS from the start. Any other port uses STARTTLS.

The message text is built in `supabase/functions/send-email/lib.ts`. The link is `{project url}/auth/v1/verify?token={token_hash}&type={email_action_type}&redirect_to={redirect_to}`. Recovery and magic-link copy tells the person to open it on the same device. A reauthentication email sends the numeric code.

Auth gives the hook 5 seconds to answer. Starting the function plus Gmail takes longer than that on a cold start, and the message still goes out after Auth has stopped waiting. The function checks the row and answers, then sends. A recovery mail to the same address is sent at most once every 3 minutes (`claim_password_reset_send`). The app uses that same wait before it asks again.

Auth letters this function sends: signup, recovery (Forgot password), invite, magic link (listing email verification), email change, and reauthentication.

Leave these Auth settings as they are:

- **Confirm email** stays off (`mailer_autoconfirm` stays true). Sign-up does not wait for a confirmation mail. Listing verification is `profiles.email_verified_at`, set when the person opens the magic link. It is not Auth's `email_confirmed_at`.
- **Authentication → Emails → SMTP** stays empty. Those fields are a different sender. This app sends from the `email_delivery` row.

The Data API cannot read the row. RLS is on and there is no policy, on purpose, same as `phone_otps`. Do not add a SELECT policy. That would expose `secret`. Admins read a redacted view with `admin_email_delivery()` (`secret_set` is true or false, never the secret) and change the row with `admin_set_email_delivery`. Passing a null secret keeps the one already saved. An empty secret clears it, and the row cannot stay enabled without a from address and a secret.

## What staging uses today

| | Staging |
|---|---|
| Project ref | `ckspplijrygjlencrduw` |
| Function | `send-email`, `verify_jwt = false` |
| Function URL | `https://ckspplijrygjlencrduw.supabase.co/functions/v1/send-email` |
| Provider | `smtp` |
| From | `Where To Park <noreply.wheretopark@gmail.com>` |
| SMTP | `smtp.gmail.com` port `465`, username `noreply.wheretopark@gmail.com` |
| Row | enabled |
| Hook | Send Email hook, HTTPS, pointed at the function URL |
| Function secret | `SEND_EMAIL_HOOK_SECRET` (same value as the hook secret) |

The Auth email rate limit on staging was 2 per hour before the hook. The hook does not remove that cap. Raise it on the project before real users need more than that.

## Production checklist

Do these in order. Stop if a step fails. Generate a **new** hook secret on production. Do not copy the staging hook secret. The Gmail App Password can be the same value if production keeps using that mailbox; type it into the production row, do not paste it here.

1. **Apply the migrations** production is missing, including `supabase/migrations/20241029000105_email_delivery.sql`. Skip `20241029000007_auth_uid.sql`. The new table arrives disabled, provider `resend`, from name `Where To Park`. See [applying-migrations.md](./applying-migrations.md).

2. **Deploy the function** `supabase/functions/send-email/` (`index.ts` and `lib.ts`) with JWT verification off. `supabase/config.toml` already has `[functions.send-email] verify_jwt = false`. The command that worked for `send-push` on this repo is:

   ```powershell
   $env:SUPABASE_ACCESS_TOKEN = "<production access token>"
   npx -y supabase@2 functions deploy send-email --project-ref pvxtdvyrqviuhhclbije --no-verify-jwt --use-api
   ```

   CLI v3 can refuse this repo's `config.toml`, and a plain `npx supabase` on this PC failed to find a Windows binary. Use `supabase@2`, or deploy from the dashboard. The function URL will be `https://pvxtdvyrqviuhhclbije.supabase.co/functions/v1/send-email`.

3. **Fill the row and turn it on** in the production SQL editor, before the hook exists. Use one of the two blocks below. Replace the secret placeholder in the editor. Do not save the SQL with a real secret into the repo.

4. **Add the Send Email hook.** It is not a row already on the page. Open **Authentication → Auth Hooks → Add hook → Send Email hook**.

   - Type: **HTTPS**
   - URL: `https://pvxtdvyrqviuhhclbije.supabase.co/functions/v1/send-email`
   - **Generate secret**, then create the hook.

   Creating the hook turns it on. Do not request a reset or a verification email until step 5 is done. Until the function has the secret, those emails fail.

5. **Save the function secret** before any mail is sent. **Edge Functions → Secrets**, name `SEND_EMAIL_HOOK_SECRET`, value the full secret from step 4, including the `v1,whsec_` prefix. The function strips that prefix when it checks the signature. One side with the prefix and the other without will reject every message (`invalid_signature`). Leave the secret out of chat.

6. **Raise the email rate limit.** Authentication → Rate Limits, the limit for emails sent (`rate_limit_email_sent`). It still applies after the hook is on. Keep it under the mailbox or Resend daily cap.

7. **Send a test** from the production app (or a build pointed at production): Forgot password, to the from address and to a different inbox. The screen always says a link was sent. Check the inbox and spam. Listing verification is the same sender: an email-and-password account opening List your space gets the magic link.

8. **If nothing arrives**, open Edge Functions → `send-email` → Logs. The log line is the provider, the Auth action, and the error text. It does not include the secret.

   | Log / response | What to fix |
   |---|---|
   | `hook_secret_missing` | `SEND_EMAIL_HOOK_SECRET` is not set on the function |
   | `invalid_signature` | Hook secret and function secret differ, or one is missing `v1,whsec_` |
   | `email_delivery_disabled` | `enabled` is false, or the row is missing |
   | `from_email_required` / `secret_required` | From address or secret is blank |
   | `smtp_required` | SMTP host, port, or username is blank |
   | `Failed to reach hook within maximum time of 5s` | The function did not answer within 5 seconds. The message may still arrive, and another tap sends another one |
   | `smtp_535` | Gmail refused the App Password |
   | A Gmail or Resend error in the function log | The mailbox password, API key, or from address was rejected |

## Gmail SMTP

This is what staging uses. A free `@gmail.com` can send. Resend cannot send as `@gmail.com`.

- Host `smtp.gmail.com`, port `465`.
- `from_email` and `smtp_username` are the same address. The display name can be `Where To Park`. A different from address is rejected unless it is already a Gmail "Send mail as" alias.
- `secret` is a Google App Password (16 characters), not the account password. Turn on 2-Step Verification first. If the only second step is a security key or passkey, add a phone prompt or an authenticator, then the App Password setting appears.
- Choosing "For my business" when creating a free Google account still makes a normal `@gmail.com`. It does not create a Workspace admin. App Passwords are created on that same account. `admin.google.com` will keep asking for an admin login.
- A personal Gmail account is about 500 messages a day. Stay under that with the Auth rate limit.
- Google will not let you reuse an address by deleting the account. Leave the mailbox in place.

```sql
update public.email_delivery
   set provider = 'smtp',
       from_email = 'noreply.wheretopark@gmail.com',
       from_name = 'Where To Park',
       smtp_host = 'smtp.gmail.com',
       smtp_port = 465,
       smtp_username = 'noreply.wheretopark@gmail.com',
       secret = '<gmail app password>',
       enabled = true
 where id = 'default';
```

## Resend

Use this when the from address is on a domain you control. Add the domain in Resend and publish the DNS records it shows. Before the domain is verified, Resend only delivers to the Resend account's own email, and only from `onboarding@resend.dev`.

```sql
update public.email_delivery
   set provider = 'resend',
       from_email = 'noreply@example.com',
       from_name = 'Where To Park',
       smtp_host = null,
       smtp_port = null,
       smtp_username = null,
       secret = '<resend api key>',
       enabled = true
 where id = 'default';
```

## Switching provider later

Update this one row. Code does not change, and the hook stays pointed at `send-email`. To change the from address without retyping the secret, call `admin_set_email_delivery` while signed in as an admin and pass `p_secret` as null. Check the row without reading the secret:

```sql
select provider, from_email, from_name, smtp_host, smtp_port, smtp_username,
       enabled,
       (secret is not null and btrim(secret) <> '') as secret_set
  from public.email_delivery
 where id = 'default';
```
