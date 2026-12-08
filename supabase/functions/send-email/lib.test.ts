import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  authEmail,
  confirmationUrl,
  deliveryProblem,
  fromHeader,
  outboundEmail,
  resendRequest,
  sendSmtpMessage,
  takeSmtpReply,
  type EmailDelivery,
  type OutboundEmail,
  type SmtpStream,
} from './lib.ts';

const resend: EmailDelivery = {
  provider: 'resend',
  from_email: 'noreply@example.com',
  from_name: 'Where To Park',
  secret: 're_test',
  smtp_host: null,
  smtp_port: null,
  smtp_username: null,
  enabled: true,
};

test('a disabled row, or one without a from address or secret, does not send', () => {
  assert.equal(deliveryProblem(null), 'email_delivery_disabled');
  assert.equal(deliveryProblem({ ...resend, enabled: false }), 'email_delivery_disabled');
  assert.equal(deliveryProblem({ ...resend, from_email: '  ' }), 'from_email_required');
  assert.equal(deliveryProblem({ ...resend, secret: '' }), 'secret_required');
  assert.equal(deliveryProblem({ ...resend, provider: 'postmark' }), 'unknown_provider');
});

test('smtp needs a host, port, and username; resend does not', () => {
  assert.equal(deliveryProblem(resend), null);
  assert.equal(
    deliveryProblem({ ...resend, provider: 'smtp' }),
    'smtp_required'
  );
  assert.equal(
    deliveryProblem({
      ...resend,
      provider: 'smtp',
      smtp_host: 'smtp.example.com',
      smtp_port: 587,
      smtp_username: 'apikey',
    }),
    null
  );
});

test('the from header uses the saved name and address', () => {
  assert.equal(fromHeader('Where To Park', 'noreply@example.com'), 'Where To Park <noreply@example.com>');
  assert.equal(fromHeader('Bad <name>', 'noreply@example.com'), 'Bad name <noreply@example.com>');
  assert.equal(fromHeader('  ', 'noreply@example.com'), 'noreply@example.com');
});

test('the confirmation link is the Auth verify URL with the redirect', () => {
  const url = confirmationUrl('https://example.supabase.co/', {
    token: '123456',
    token_hash: 'abc',
    redirect_to: 'wheretopark://reset-password',
    email_action_type: 'recovery',
    site_url: 'http://localhost:3000',
  });
  assert.equal(
    url,
    'https://example.supabase.co/auth/v1/verify?token=abc&type=recovery&redirect_to=wheretopark%3A%2F%2Freset-password'
  );
});

test('a reset email asks them to open the link on the same device', () => {
  const message = authEmail('https://example.supabase.co', {
    token: '123456',
    token_hash: 'abc',
    redirect_to: 'https://where-to-park.expo.app/reset-password',
    email_action_type: 'recovery',
    site_url: 'https://where-to-park.expo.app',
  });
  assert.equal(message.subject, 'Reset your password');
  assert.match(message.text, /device where you asked/);
  assert.match(message.html, /auth\/v1\/verify\?token=abc/);
  assert.doesNotMatch(message.html, /123456/);
});

test('a sign-in link email and a verification code email', () => {
  const link = authEmail('https://example.supabase.co', {
    token: '999',
    token_hash: 'hash',
    redirect_to: 'wheretopark://verify-email',
    email_action_type: 'magiclink',
    site_url: 'https://where-to-park.expo.app',
  });
  assert.equal(link.subject, 'Your sign-in link');
  assert.match(link.text, /this device/);
  const code = authEmail('https://example.supabase.co', {
    token: '654321',
    token_hash: '',
    redirect_to: '',
    email_action_type: 'reauthentication',
    site_url: '',
  });
  assert.equal(code.subject, 'Your verification code');
  assert.match(code.text, /654321/);
});

test('the Resend body is the message and does not contain the API key', () => {
  const email = outboundEmail(
    resend,
    'person@example.com',
    authEmail('https://example.supabase.co', {
      token: '1',
      token_hash: 'h',
      redirect_to: 'wheretopark://reset-password',
      email_action_type: 'recovery',
      site_url: '',
    })
  );
  const request = resendRequest(email);
  assert.equal(request.url, 'https://api.resend.com/emails');
  const body = JSON.parse(request.body);
  assert.equal(body.from, 'Where To Park <noreply@example.com>');
  assert.deepEqual(body.to, ['person@example.com']);
  assert.equal(body.subject, 'Reset your password');
  assert.equal(request.body.includes('re_test'), false);
});

function scriptedSmtp(chunks: string[]): SmtpStream & { written: string } {
  const encoder = new TextEncoder();
  const pending = chunks.map((chunk) => encoder.encode(chunk));
  const stream = {
    written: '',
    async read(buffer: Uint8Array) {
      const next = pending.shift();
      if (!next) return null;
      buffer.set(next);
      return next.length;
    },
    async write(data: Uint8Array) {
      stream.written += new TextDecoder().decode(data);
      return data.length;
    },
  };
  return stream;
}

const letter: OutboundEmail = {
  from: 'Where To Park <noreply@example.com>',
  to: 'person@example.com',
  subject: 'Reset your password',
  html: '<p>Hello</p>',
  text: 'Hello\r\n.secret',
};

test('a multiline SMTP reply is one code, and a split line waits', () => {
  assert.equal(takeSmtpReply('250-PIPELINING\r\n')?.code, undefined);
  const full = takeSmtpReply('250-PIPELINING\r\n250 OK\r\nleftover');
  assert.equal(full?.code, 250);
  assert.equal(full?.rest, 'leftover');
  assert.equal(takeSmtpReply('220 ready\r\n')?.code, 220);
});

test('smtp login sends the message and stops after QUIT', async () => {
  const stream = scriptedSmtp([
    '220 ready\r\n',
    '250-PIPELINING\r\n250 OK\r\n',
    '334 VXNlcm5hbWU6\r\n',
    '334 UGFzc3dvcmQ6\r\n',
    '235 accepted\r\n',
    '250 ok\r\n',
    '250 ok\r\n',
    '354 go\r\n',
    '250 queued\r\n',
  ]);
  await sendSmtpMessage(stream, letter, { username: 'noreply@example.com', password: 'app-secret' }, {
    date: 'Wed, 9 Dec 2026 00:00:00 GMT',
  });
  assert.match(stream.written, /^EHLO wheretopark\r\nAUTH LOGIN\r\n/);
  assert.match(stream.written, new RegExp(`${btoa('noreply@example.com')}\\r\\n${btoa('app-secret')}\\r\\n`));
  assert.match(stream.written, /MAIL FROM:<noreply@example.com>\r\nRCPT TO:<person@example.com>\r\nDATA\r\n/);
  assert.match(stream.written, /\r\n\.\.secret\r\n/);
  assert.match(stream.written, /\r\n\.\r\nQUIT\r\n$/);
  assert.equal(stream.written.includes('NOOP'), false);
});

test('a refused smtp login stops with that code', async () => {
  const stream = scriptedSmtp([
    '220 ready\r\n',
    '250 OK\r\n',
    '334 next\r\n',
    '334 next\r\n',
    '535 bad\r\n',
  ]);
  await assert.rejects(
    () => sendSmtpMessage(stream, letter, { username: 'noreply@example.com', password: 'nope' }),
    /smtp_535/
  );
});
