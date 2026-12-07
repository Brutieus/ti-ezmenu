import type { Bindings } from '../types';

const SUPPORT_EMAIL = 'support@totallyimpressivemke.com';

export interface SendMailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  actionUrl?: string;
}

export async function sendMail(env: Bindings, msg: SendMailInput): Promise<void> {
  if (env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM || 'TI EZMenu <noreply@tiezmenu.com>',
        reply_to: SUPPORT_EMAIL,
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      }),
    });
    if (!res.ok) {
      console.error(JSON.stringify({ event: 'resend_error', status: res.status }));
    }
    return;
  }

  // Local development fallback: record in dev_outbox so local testing can click verification/reset links
  if (env.DEV_AUTH_MODE === 'true') {
    await env.DB.prepare(
      `INSERT INTO dev_outbox (id, to_email, subject, action_url, body_preview)
       VALUES (?, ?, ?, ?, ?)`
    )
      .bind(crypto.randomUUID(), msg.to, msg.subject, msg.actionUrl ?? null, msg.text.slice(0, 400))
      .run();
  }
}
