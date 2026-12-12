/** How auth mail is sent. One database row. The secret never leaves the server. */
export type EmailDelivery = {
  provider: string;
  from_email: string | null;
  from_name: string | null;
  secret: string | null;
  smtp_host: string | null;
  smtp_port: number | null;
  smtp_username: string | null;
  enabled: boolean;
};

export type AuthEmailData = {
  token: string;
  token_hash: string;
  redirect_to: string;
  email_action_type: string;
  site_url: string;
};

export type OutboundEmail = {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
};

const SUBJECTS: Record<string, string> = {
  signup: 'Confirm your email',
  recovery: 'Reset your password',
  invite: "You've been invited",
  magiclink: 'Your sign-in link',
  email_change: 'Confirm your new email address',
  email_change_new: 'Confirm your new email address',
  reauthentication: 'Your verification code',
};

/** null when this row can send. Otherwise a short reason. */
export function deliveryProblem(row: EmailDelivery | null): string | null {
  if (!row || !row.enabled) return 'email_delivery_disabled';
  const from = (row.from_email || '').trim();
  const secret = (row.secret || '').trim();
  if (!from) return 'from_email_required';
  if (!secret) return 'secret_required';
  if (row.provider === 'resend') return null;
  if (row.provider === 'smtp') {
    if (!(row.smtp_host || '').trim() || !row.smtp_port || !(row.smtp_username || '').trim()) {
      return 'smtp_required';
    }
    return null;
  }
  return 'unknown_provider';
}

/** "Where To Park <noreply@example.com>", or the address alone when there is no name. */
export function fromHeader(name: string | null, email: string): string {
  const n = (name || '').replace(/[<>"\r\n]/g, '').trim();
  return n ? `${n} <${email.trim()}>` : email.trim();
}

/** The link Supabase Auth would have put in the message. */
export function confirmationUrl(supabaseUrl: string, data: AuthEmailData): string {
  const base = supabaseUrl.replace(/\/+$/, '');
  const url = new URL(`${base}/auth/v1/verify`);
  url.searchParams.set('token', data.token_hash);
  url.searchParams.set('type', data.email_action_type);
  if (data.redirect_to) url.searchParams.set('redirect_to', data.redirect_to);
  return url.toString();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function linkMessage(intro: string, url: string): { html: string; text: string } {
  return {
    html:
      `<p>${escapeHtml(intro)}</p>` +
      `<p><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p>` +
      `<p>If you didn't ask for this, you can ignore this email.</p>`,
    text: `${intro}\n\n${url}\n\nIf you didn't ask for this, you can ignore this email.`,
  };
}

/** Subject and body for one auth email. The link is the verify URL, not a raw token. */
export function authEmail(
  supabaseUrl: string,
  data: AuthEmailData
): { subject: string; html: string; text: string } {
  const subject = SUBJECTS[data.email_action_type] || 'Where To Park';
  if (data.email_action_type === 'reauthentication') {
    const code = data.token || '';
    return {
      subject,
      html: `<p>Your verification code is <strong>${escapeHtml(code)}</strong>.</p>`,
      text: `Your verification code is ${code}.`,
    };
  }
  const url = confirmationUrl(supabaseUrl, data);
  const intro =
    data.email_action_type === 'recovery'
      ? 'We received a request to reset your password. Open this link on the device where you asked for it.'
      : data.email_action_type === 'magiclink'
        ? 'Open this link on this device to continue.'
        : data.email_action_type === 'signup'
          ? 'Open this link to confirm your email address.'
          : data.email_action_type === 'invite'
            ? 'You have been invited to Where To Park. Open this link to accept.'
            : data.email_action_type === 'email_change' ||
                data.email_action_type === 'email_change_new'
              ? 'Open this link to confirm your new email address.'
              : 'Open this link to continue.';
  const body = linkMessage(intro, url);
  return { subject, ...body };
}

export function outboundEmail(
  row: EmailDelivery,
  to: string,
  message: { subject: string; html: string; text: string }
): OutboundEmail {
  return {
    from: fromHeader(row.from_name, row.from_email || ''),
    to,
    subject: message.subject,
    html: message.html,
    text: message.text,
  };
}

/** Resend's HTTPS API body. The caller sends the API key as the Authorization header. */
export function resendRequest(email: OutboundEmail): { url: string; body: string } {
  return {
    url: 'https://api.resend.com/emails',
    body: JSON.stringify({
      from: email.from,
      to: [email.to],
      subject: email.subject,
      html: email.html,
      text: email.text,
    }),
  };
}

export type SmtpStream = {
  read(buffer: Uint8Array): Promise<number | null>;
  write(data: Uint8Array): Promise<number>;
};

const smtpEncoder = new TextEncoder();
const smtpDecoder = new TextDecoder();

/** The address inside "Name <addr>", or the string itself. */
export function mailboxAddress(from: string): string {
  const match = from.match(/<([^<>]+)>/);
  return (match ? match[1] : from).trim();
}

/**
 * One complete SMTP reply, including a multiline 250- block.
 * null when the buffer does not yet contain the final line.
 */
export function takeSmtpReply(buffer: string): { code: number; rest: string } | null {
  let scan = buffer;
  let consumed = 0;
  while (scan.length) {
    const nl = scan.indexOf('\n');
    if (nl < 0) return null;
    const line = scan.slice(0, nl).replace(/\r$/, '');
    const size = nl + 1;
    const codeText = line.slice(0, 3);
    const mark = line[3];
    if (line.length >= 4 && /^\d{3}$/.test(codeText) && mark === ' ') {
      return { code: Number(codeText), rest: buffer.slice(consumed + size) };
    }
    if (!(line.length >= 4 && /^\d{3}$/.test(codeText) && mark === '-')) {
      throw new Error('smtp_bad_reply');
    }
    consumed += size;
    scan = scan.slice(size);
  }
  return null;
}

/** DATA payload. A line that starts with a dot is stuffed so it is not the end of the message. */
export function smtpBody(email: OutboundEmail, date: string): string {
  const boundary = 'wtp-alt';
  const lines = [
    `From: ${email.from}`,
    `To: ${email.to}`,
    `Subject: ${email.subject}`,
    `Date: ${date}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    email.text,
    `--${boundary}`,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    email.html,
    `--${boundary}--`,
    '',
  ];
  return lines
    .join('\r\n')
    .split('\r\n')
    .map((line) => (line.startsWith('.') ? `.${line}` : line))
    .join('\r\n');
}

async function readSmtpCode(stream: SmtpStream, pending: { text: string }): Promise<number> {
  const bytes = new Uint8Array(2048);
  while (true) {
    const reply = takeSmtpReply(pending.text);
    if (reply) {
      pending.text = reply.rest;
      return reply.code;
    }
    const n = await stream.read(bytes);
    if (n == null || n === 0) throw new Error('smtp_closed');
    pending.text += smtpDecoder.decode(bytes.subarray(0, n), { stream: true });
  }
}

async function writeSmtpLine(stream: SmtpStream, line: string): Promise<void> {
  await stream.write(smtpEncoder.encode(`${line}\r\n`));
}

async function expectSmtp(
  stream: SmtpStream,
  pending: { text: string },
  code: number
): Promise<void> {
  const got = await readSmtpCode(stream, pending);
  if (got !== code) throw new Error(`smtp_${got}`);
}

/**
 * One SMTP session on an already-open connection. Port 465 is already TLS.
 * Other ports pass startTls, which is called after STARTTLS.
 * The session ends with QUIT. It does not send NOOP or wait in a loop.
 */
export async function sendSmtpMessage(
  stream: SmtpStream,
  email: OutboundEmail,
  auth: { username: string; password: string },
  options?: { date?: string; startTls?: (stream: SmtpStream) => Promise<SmtpStream> }
): Promise<void> {
  const pending = { text: '' };
  const date = options?.date || new Date().toUTCString();
  await expectSmtp(stream, pending, 220);
  await writeSmtpLine(stream, 'EHLO wheretopark');
  await expectSmtp(stream, pending, 250);
  if (options?.startTls) {
    await writeSmtpLine(stream, 'STARTTLS');
    await expectSmtp(stream, pending, 220);
    stream = await options.startTls(stream);
    pending.text = '';
    await writeSmtpLine(stream, 'EHLO wheretopark');
    await expectSmtp(stream, pending, 250);
  }
  await writeSmtpLine(stream, 'AUTH LOGIN');
  await expectSmtp(stream, pending, 334);
  await writeSmtpLine(stream, btoa(auth.username));
  await expectSmtp(stream, pending, 334);
  await writeSmtpLine(stream, btoa(auth.password));
  await expectSmtp(stream, pending, 235);
  await writeSmtpLine(stream, `MAIL FROM:<${mailboxAddress(email.from)}>`);
  await expectSmtp(stream, pending, 250);
  await writeSmtpLine(stream, `RCPT TO:<${email.to}>`);
  await expectSmtp(stream, pending, 250);
  await writeSmtpLine(stream, 'DATA');
  await expectSmtp(stream, pending, 354);
  await stream.write(smtpEncoder.encode(`${smtpBody(email, date)}\r\n.\r\n`));
  await expectSmtp(stream, pending, 250);
  await writeSmtpLine(stream, 'QUIT');
}
