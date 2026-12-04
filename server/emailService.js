import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
dotenv.config();

let transporter = null;
let transporterMode = null; // 'resend' | 'smtp' | 'local'

function smtpConfigured() {
  const host = String(process.env.SMTP_HOST || '').trim();
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();
  if (!host || !user || !pass) return false;

  // Office365/Outlook SMTP from Render free tier usually hangs or is blocked.
  // Prefer free Resend; skip legacy corporate SMTP unless explicitly forced.
  const forceLegacy = process.env.FORCE_SMTP === 'true';
  const isOffice365 = /office365|outlook\.office|smtp\.office/i.test(host);
  if (!forceLegacy && isOffice365 && (process.env.RENDER || process.env.SKIP_OFFICE365_SMTP === 'true')) {
    console.warn(
      '📧 Skipping Office365 SMTP on cloud host (unreliable). Set RESEND_API_KEY (free) or FORCE_SMTP=true.'
    );
    return false;
  }
  return true;
}

function resendConfigured() {
  return !!String(process.env.RESEND_API_KEY || '').trim();
}

export function getEmailProviderStatus() {
  const providers = [];
  if (resendConfigured()) providers.push('resend');
  if (smtpConfigured()) providers.push(`smtp:${process.env.SMTP_HOST}`);
  return {
    configured: providers.length > 0,
    providers,
    from: process.env.SMTP_FROM || process.env.RESEND_FROM || null,
    mode: transporterMode || (resendConfigured() ? 'resend' : smtpConfigured() ? 'smtp' : 'local'),
  };
}

/**
 * Free Resend HTTP API — https://resend.com (3,000 emails/mo free).
 * Set RESEND_API_KEY. Default from: onboarding@resend.dev (test) or your verified domain.
 */
async function sendViaResend({ to, subject, html, text, fromAddress, replyTo }) {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) return null;

  // Prefer Resend's free onboarding sender unless a verified domain from-address is set.
  // Corporate SMTP_FROM (e.g. @kgisl.com) often fails Resend domain checks.
  const configuredFrom = String(
    fromAddress || process.env.RESEND_FROM || process.env.SMTP_FROM || ''
  ).trim();
  const fromLooksUnverified =
    !configuredFrom ||
    /kgisl\.com|office365|onmicrosoft/i.test(configuredFrom) ||
    process.env.RESEND_FORCE_ONBOARDING === 'true';
  const from = fromLooksUnverified
    ? 'DobbyPay Music <onboarding@resend.dev>'
    : configuredFrom;

  const body = {
    from,
    to: [to],
    subject,
    html: html || undefined,
    text: text || undefined,
  };
  if (replyTo || process.env.SMTP_REPLYTO) {
    body.reply_to = replyTo || process.env.SMTP_REPLYTO;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.message || data?.error || `Resend HTTP ${res.status}`);
    }
    return { success: true, messageId: data?.id || `resend-${Date.now()}`, provider: 'resend' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Nodemailer SMTP — Brevo free (smtp-relay.brevo.com), Gmail app password, Office365, etc.
 */
async function getSmtpTransporter() {
  if (transporter && transporterMode === 'smtp') return transporter;

  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);

  if (!host || !user || !pass) {
    transporterMode = 'local';
    transporter = {
      sendMail: async (mailOptions) => {
        console.log(
          `📬 [EMAIL LOCAL ONLY] To: ${mailOptions.to} | Subject: "${mailOptions.subject}"`
        );
        return { messageId: 'dobbypay-local-' + Date.now() };
      },
    };
    console.log(
      '📧 No SMTP/Resend configured — emails log locally only. Set RESEND_API_KEY (free) or SMTP_*.'
    );
    return transporter;
  }

  transporterMode = 'smtp';
  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 20000,
    greetingTimeout: 20000,
    socketTimeout: 25000,
    tls: { rejectUnauthorized: false },
    requireTLS: port === 587,
  });
  console.log(`📧 SMTP transporter ready: ${host}:${port} as ${user}`);
  return transporter;
}

export function resetEmailTransporter() {
  transporter = null;
  transporterMode = null;
}

/**
 * Generic email sender — prefers free Resend API, then SMTP.
 */
export async function sendCustomEmail({ to, subject, html, text }) {
  if (!to) return { success: false, error: 'Recipient required' };

  const fromAddress =
    process.env.SMTP_FROM ||
    process.env.RESEND_FROM ||
    '"DobbyPay Music" <onboarding@resend.dev>';

  // 1) Free Resend first (most reliable on Render)
  if (resendConfigured()) {
    try {
      const result = await sendViaResend({
        to,
        subject,
        html,
        text,
        fromAddress: process.env.RESEND_FROM || fromAddress,
      });
      if (result?.success) {
        console.log(`📧 Sent via Resend → ${to} (${result.messageId})`);
        return result;
      }
    } catch (err) {
      console.error('Resend send failed:', err.message);
      // Fall through to SMTP if available
      if (!smtpConfigured()) {
        return { success: false, error: err.message, provider: 'resend' };
      }
      console.warn('Falling back to SMTP after Resend failure…');
    }
  }

  // 2) SMTP (Brevo / Gmail / Office365 / etc.)
  try {
    const mailTransporter = await getSmtpTransporter();
    const info = await mailTransporter.sendMail({
      from: fromAddress,
      to,
      subject,
      text: text || '',
      html: html || text,
      replyTo: process.env.SMTP_REPLYTO || undefined,
    });

    if (transporterMode === 'local') {
      return {
        success: false,
        error:
          'Email not delivered — configure free Resend (RESEND_API_KEY) or SMTP on the server.',
        provider: 'local',
        messageId: info.messageId,
      };
    }

    console.log(`📧 Sent via SMTP → ${to} (${info.messageId})`);
    return {
      success: true,
      messageId: info.messageId,
      provider: 'smtp',
      host: process.env.SMTP_HOST,
    };
  } catch (err) {
    console.error('Error sending email:', err.message);
    // Force recreate transporter next time (stale sockets after timeout)
    resetEmailTransporter();
    return { success: false, error: err.message, provider: transporterMode || 'smtp' };
  }
}

/**
 * Send account approval email to customer (supports both Admin stage 1 and Super Admin stage 2)
 */
export async function sendCustomerApprovalEmail({
  toEmail,
  customerName,
  role = 'client',
  approvedBy = 'Admin & Super Admin',
  stage = 'super_approve',
}) {
  if (!toEmail) return { success: false, error: 'Recipient email required' };

  const name = customerName || 'Valued Listener';
  const appUrl = process.env.APP_URL || 'https://dobbypay-music.onrender.com/';

  const isAdminStage = stage === 'admin_approve';
  const isRejected = stage === 'admin_reject' || stage === 'super_reject';

  let subject = '🎉 Your DobbyPay Music Account Has Been Approved & Activated!';
  if (isAdminStage) {
    subject = '⏳ DobbyPay Music: Registration Approved by Admin (Pending Final Activation)';
  } else if (isRejected) {
    subject = 'DobbyPay Music: Account Registration Status Update';
  }

  const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${subject}</title>
</head>
<body style="font-family:Segoe UI,Arial,sans-serif;background:#0b0b0d;color:#fff;padding:20px;">
  <div style="max-width:560px;margin:0 auto;background:#18181c;border-radius:16px;padding:28px;border:1px solid #333;">
    <h1 style="margin:0 0 8px;color:#FF6B00;">DobbyPay Music</h1>
    <p style="color:#d4d4d8;line-height:1.5;">Hi ${name},</p>
    ${
      isRejected
        ? `<p style="color:#d4d4d8;">Your registration was reviewed by <strong>${approvedBy}</strong> and could not be approved at this time.</p>`
        : isAdminStage
          ? `<p style="color:#d4d4d8;">Admin approved your registration. Waiting for Super Admin activation.</p>`
          : `<p style="color:#d4d4d8;">Your account is <strong style="color:#22c55e;">active</strong>. Sign in at <a href="${appUrl}" style="color:#FF6B00;">${appUrl}</a>.</p>`
    }
    <p style="color:#71717a;font-size:12px;margin-top:24px;">Automated message from DobbyPay Music Cloud</p>
  </div>
</body>
</html>`;

  const result = await sendCustomEmail({
    to: toEmail,
    subject,
    text: `Hello ${name}!\n\nYour DobbyPay Music account (${toEmail}) status was updated by ${approvedBy}.\n\n${appUrl}`,
    html: htmlContent,
  });

  if (!result.success) {
    console.error(`❌ Failed to send approval email to ${toEmail}:`, result.error);
  }
  return result;
}
