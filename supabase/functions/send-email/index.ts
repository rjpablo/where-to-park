// Auth Send Email hook. Reads public.email_delivery and sends through that
// provider. Resend uses its HTTPS API. smtp uses the host, port, and username
// on the same row, with the secret as the password. Changing the row switches
// the provider; this function does not hard-code a host.
//
// Called by Supabase Auth with a webhook signature (SEND_EMAIL_HOOK_SECRET),
// not a user JWT. Deployed with verify_jwt = false.
//
// Auth stops waiting after 5 seconds. A cold start plus Gmail takes longer
// than that, and the message still goes out after Auth has given up. The
// handler answers as soon as the row is valid, then sends in the background.
declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import {
  authEmail,
  deliveryProblem,
  outboundEmail,
  resendRequest,
  sendSmtpMessage,
  type AuthEmailData,
  type EmailDelivery,
  type OutboundEmail,
} from './lib.ts';

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function hookSecret(): string | null {
  const raw = Deno.env.get('SEND_EMAIL_HOOK_SECRET');
  if (!raw) return null;
  return raw.replace(/^v1,whsec_/, '');
}

async function sendResend(email: OutboundEmail, secret: string): Promise<void> {
  const request = resendRequest(email);
  const res = await fetch(request.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
    },
    body: request.body,
  });
  if (res.ok) return;
  const text = await res.text();
  let message = `resend ${res.status}`;
  try {
    const parsed = JSON.parse(text) as { message?: string };
    if (parsed.message) message = parsed.message;
  } catch {
    if (text) message = text.slice(0, 300);
  }
  throw new Error(message);
}

async function sendSmtp(email: OutboundEmail, row: EmailDelivery): Promise<void> {
  const hostname = (row.smtp_host || '').trim();
  const port = row.smtp_port || 465;
  const auth = {
    username: (row.smtp_username || '').trim(),
    password: (row.secret || '').trim(),
  };
  let conn: Deno.Conn =
    port === 465
      ? await Deno.connectTls({ hostname, port })
      : await Deno.connect({ hostname, port });
  try {
    await sendSmtpMessage(conn, email, auth, {
      startTls:
        port === 465
          ? undefined
          : async () => {
              conn = await Deno.startTls(conn, { hostname });
              return conn;
            },
    });
  } finally {
    try {
      conn.close();
    } catch {
      // The server may already have closed after QUIT.
    }
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(400, { error: { message: 'method_not_allowed' } });
  const secret = hookSecret();
  if (!secret) return json(401, { error: { message: 'hook_secret_missing' } });

  const payload = await req.text();
  const headers = Object.fromEntries(req.headers);
  let userEmail = '';
  let emailData: AuthEmailData;
  try {
    const verified = new Webhook(secret).verify(payload, headers) as {
      user: { email?: string };
      email_data: AuthEmailData;
    };
    userEmail = (verified.user?.email || '').trim();
    emailData = verified.email_data;
  } catch {
    return json(401, { error: { message: 'invalid_signature' } });
  }
  if (!userEmail || !emailData?.email_action_type) {
    return json(400, { error: { message: 'incomplete_email' } });
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } }
  );
  const { data, error } = await admin
    .from('email_delivery')
    .select(
      'provider, from_email, from_name, secret, smtp_host, smtp_port, smtp_username, enabled'
    )
    .eq('id', 'default')
    .maybeSingle();
  if (error) return json(500, { error: { message: 'email_settings_unreadable' } });

  const row = (data || null) as EmailDelivery | null;
  const problem = deliveryProblem(row);
  if (problem || !row) return json(500, { error: { message: problem || 'email_delivery_disabled' } });

  const action = emailData.email_action_type;
  if (action === 'recovery') {
    const { data: claimed, error: claimError } = await admin.rpc('claim_password_reset_send', {
      p_email: userEmail,
    });
    if (claimError) {
      console.error(`send-email recovery cooldown: ${claimError.message}`);
    } else if (claimed === false) {
      return json(429, {
        error: {
          http_code: 429,
          message: 'Wait 3 minutes before requesting another link.',
        },
      });
    }
  }

  const message = authEmail(Deno.env.get('SUPABASE_URL') ?? '', emailData);
  const email = outboundEmail(row, userEmail, message);
  const provider = row.provider;
  const sending =
    provider === 'smtp'
      ? sendSmtp(email, row)
      : sendResend(email, (row.secret || '').trim());
  EdgeRuntime.waitUntil(
    sending.catch((e) => {
      const messageText = e instanceof Error ? e.message : 'send_failed';
      console.error(`send-email ${provider} ${action}: ${messageText}`);
    })
  );
  return json(200, {});
});
