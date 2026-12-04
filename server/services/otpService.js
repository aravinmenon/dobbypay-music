import crypto from 'crypto';
import pool, { isDatabaseOnline } from '../db.js';
import { sendCustomEmail } from '../emailService.js';
import { notifyWhatsApp, normalizeWhatsAppPhone } from '../whatsappService.js';

function hashCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

export function generateOtpCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * Create + deliver OTP for password reset (email and/or WhatsApp).
 */
export async function issuePasswordResetOtp({ user, channel = 'email' }) {
  if (!isDatabaseOnline() || !pool) {
    return { success: false, error: 'Database offline' };
  }

  const code = generateOtpCode();
  const codeHash = hashCode(code);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
  const identifier = String(user.email || user.name || '').toLowerCase();
  const preferred = String(channel || 'email').toLowerCase();
  const useWhatsApp = preferred === 'whatsapp' && normalizeWhatsAppPhone(user.phone);
  const deliveryChannel = useWhatsApp ? 'whatsapp' : 'email';

  await pool.query(
    `INSERT INTO auth_otp_codes (user_id, identifier, purpose, code_hash, channel, expires_at)
     VALUES (?, ?, 'password_reset', ?, ?, ?)`,
    [user.id, identifier, codeHash, deliveryChannel, expiresAt]
  );

  const message =
    `DobbyPay Music password reset code: ${code}\n` +
    `Valid for 10 minutes. If you did not request this, ignore the message.`;

  const allowInlineOtp =
    process.env.OTP_DEBUG === 'true' ||
    process.env.OTP_INLINE_ON_MAIL_FAIL === 'true' ||
    process.env.NODE_ENV !== 'production';

  if (deliveryChannel === 'whatsapp') {
    const wa = await notifyWhatsApp({
      toPhone: user.phone,
      message,
      label: 'otp-reset',
    });
    if (!wa.sent) {
      // Fall back to email if WhatsApp auto-send unavailable
      const mailHtml = `<p>Your password reset code is <strong>${code}</strong>.</p><p>Valid for 10 minutes.</p>`;
      let mail = null;
      if (user.email) {
        mail = await sendCustomEmail({
          to: user.email,
          subject: 'DobbyPay Music — Password reset code',
          text: message,
          html: mailHtml,
        }).catch((err) => ({ success: false, error: err.message }));
      }

      // Resend free/test often only allows the account owner — try that next
      const ownerMail = String(
        process.env.OTP_FALLBACK_EMAIL ||
          process.env.RESEND_OWNER_EMAIL ||
          'aravinmenon000@gmail.com'
      )
        .trim()
        .toLowerCase();
      if (!mail?.success && ownerMail && ownerMail !== String(user.email || '').toLowerCase()) {
        mail = await sendCustomEmail({
          to: ownerMail,
          subject: `DobbyPay Music — OTP for ${user.phone || user.email || user.name}`,
          text: message,
          html: mailHtml,
        }).catch((err) => ({ success: false, error: err.message }));
      }

      if (mail?.success) {
        return {
          success: true,
          channel: 'email',
          expiresInSec: 600,
          message:
            'WhatsApp send unavailable — OTP emailed instead. ' +
            (wa?.hint ||
              'Set GREEN_API_ID_INSTANCE + GREEN_API_TOKEN_INSTANCE (authorize QR once) for WhatsApp OTP.'),
          whatsappStatus: wa,
          provider: mail.provider,
          ...(allowInlineOtp ? { debugCode: code } : {}),
        };
      }

      // Reliable demo/prod fallback: always complete reset when inline OTP is enabled
      if (allowInlineOtp) {
        const notConfigured = wa?.reason === 'no_whatsapp_api_configured';
        return {
          success: true,
          channel: 'inline',
          expiresInSec: 600,
          debugCode: code,
          whatsappConfigured: !notConfigured,
          whatsappStatus: wa,
          message: notConfigured
            ? 'OTP ready on screen. WhatsApp gateway not connected yet — add GREEN_API_* (first) and optional CALLMEBOT_APIKEY on Render, then redeploy for real WhatsApp delivery.'
            : 'OTP ready on screen. WhatsApp/email delivery failed — use the code below to reset your password.',
        };
      }

      const notConfigured = wa?.reason === 'no_whatsapp_api_configured';
      return {
        success: false,
        channel: 'whatsapp',
        error: notConfigured
          ? 'WhatsApp auto-send is not connected. Add Green API first (GREEN_API_ID_INSTANCE + GREEN_API_TOKEN_INSTANCE, scan QR) and optionally CallMeBot fallback (CALLMEBOT_APIKEY + CALLMEBOT_PHONE=+919597072006) on Render.'
          : wa?.hint ||
            wa?.errors?.join('; ') ||
            'WhatsApp OTP delivery failed. Green API is tried first; CallMeBot is the fallback for the admin phone.',
        whatsappStatus: wa,
        whatsappConfigured: !notConfigured,
      };
    }
    return {
      success: true,
      channel: 'whatsapp',
      expiresInSec: 600,
      message: 'OTP sent on WhatsApp.',
      provider: wa.provider,
    };
  }

  if (!user.email) {
    return {
      success: false,
      error: 'No email on this account. Use WhatsApp OTP with your mobile number.',
    };
  }

  const mail = await sendCustomEmail({
    to: user.email,
    subject: 'DobbyPay Music — Password reset code',
    text: message,
    html:
      `<div style="font-family:Segoe UI,Arial,sans-serif;padding:20px;background:#0b0b0d;color:#fff;">` +
      `<h2 style="color:#FF6B00;">Password reset</h2>` +
      `<p>Your one-time code is:</p>` +
      `<p style="font-size:28px;font-weight:800;letter-spacing:4px;">${code}</p>` +
      `<p style="color:#a1a1aa;">Valid for 10 minutes. If you did not request this, ignore the email.</p>` +
      `</div>`,
  }).catch((err) => ({ success: false, error: err.message }));

  if (mail && mail.success === false) {
    console.warn('OTP email failed:', mail.error || '', '→', user.email);
    if (allowInlineOtp) {
      return {
        success: true,
        channel: 'inline',
        expiresInSec: 600,
        debugCode: code,
        message:
          'OTP ready on screen. Email delivery failed — use the code below. ' +
          `(${mail.error || 'SMTP/Resend error'})`,
      };
    }
    return {
      success: false,
      channel: 'email',
      error:
        `Email delivery failed (${mail.error || 'SMTP/Resend error'}). ` +
        'Set free RESEND_API_KEY on Render (https://resend.com) or fix SMTP credentials.',
    };
  }

  return {
    success: true,
    channel: 'email',
    expiresInSec: 600,
    message: `OTP sent to ${maskEmail(user.email)}.`,
    provider: mail?.provider || 'email',
    ...(process.env.OTP_DEBUG === 'true' ? { debugCode: code } : {}),
  };
}

function maskEmail(email) {
  const s = String(email || '');
  const at = s.indexOf('@');
  if (at < 2) return '***';
  return `${s[0]}***${s.slice(at - 1)}`;
}

export async function verifyPasswordResetOtp({ identifier, code }) {
  if (!isDatabaseOnline() || !pool) {
    return { success: false, error: 'Database offline' };
  }
  let ident = String(identifier || '').trim().toLowerCase();
  const codeHash = hashCode(String(code || '').trim());

  let [rows] = await pool.query(
    `SELECT * FROM auth_otp_codes
     WHERE identifier = ? AND purpose = 'password_reset' AND consumed_at IS NULL
     ORDER BY id DESC LIMIT 1`,
    [ident]
  );

  // Phone-based reset: OTP rows are keyed by email/name — resolve mobile → account identifier
  if (!rows?.[0]) {
    const phoneDigits = String(identifier || '').replace(/\D/g, '');
    if (phoneDigits.length >= 10) {
      const last10 = phoneDigits.slice(-10);
      const [users] = await pool.query(
        `SELECT id, email, name FROM users
         WHERE REPLACE(REPLACE(REPLACE(REPLACE(IFNULL(phone,''), '+', ''), ' ', ''), '-', ''), '(', '') LIKE ?
         LIMIT 1`,
        [`%${last10}`]
      );
      const accountIdent = String(users?.[0]?.email || users?.[0]?.name || '')
        .trim()
        .toLowerCase();
      if (accountIdent) {
        ident = accountIdent;
        [rows] = await pool.query(
          `SELECT * FROM auth_otp_codes
           WHERE identifier = ? AND purpose = 'password_reset' AND consumed_at IS NULL
           ORDER BY id DESC LIMIT 1`,
          [ident]
        );
      }
    }
  }

  const row = rows?.[0];
  if (!row) return { success: false, error: 'Invalid or expired OTP' };
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return { success: false, error: 'OTP expired' };
  }
  if (Number(row.attempts) >= 5) {
    return { success: false, error: 'Too many OTP attempts' };
  }

  await pool.query(`UPDATE auth_otp_codes SET attempts = attempts + 1 WHERE id = ?`, [row.id]);

  if (row.code_hash !== codeHash) {
    return { success: false, error: 'Invalid or expired OTP' };
  }

  await pool.query(`UPDATE auth_otp_codes SET consumed_at = NOW() WHERE id = ?`, [row.id]);
  return { success: true, userId: row.user_id, identifier: row.identifier };
}
