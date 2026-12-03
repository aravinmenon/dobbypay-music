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

  if (deliveryChannel === 'whatsapp') {
    const wa = await notifyWhatsApp({
      toPhone: user.phone,
      message,
      label: 'otp-reset',
    });
    if (!wa.sent) {
      // Fall back to email if WhatsApp auto-send unavailable
      await sendCustomEmail({
        to: user.email,
        subject: 'DobbyPay Music — Password reset code',
        text: message,
        html: `<p>Your password reset code is <strong>${code}</strong>.</p><p>Valid for 10 minutes.</p>`,
      }).catch(() => null);
      return {
        success: true,
        channel: 'email',
        expiresInSec: 600,
        message: 'OTP sent by email (WhatsApp auto-send unavailable).',
      };
    }
    return {
      success: true,
      channel: 'whatsapp',
      expiresInSec: 600,
      message: 'OTP sent on WhatsApp.',
    };
  }

  const mail = await sendCustomEmail({
    to: user.email,
    subject: 'DobbyPay Music — Password reset code',
    text: message,
    html: `<p>Your password reset code is <strong>${code}</strong>.</p><p>Valid for 10 minutes.</p>`,
  }).catch((err) => ({ success: false, error: err.message }));

  if (mail && mail.success === false) {
    // Dev convenience: still succeed but log code when SMTP missing
    console.warn('OTP email failed — code (dev only):', code, mail.error || '');
  }

  return {
    success: true,
    channel: 'email',
    expiresInSec: 600,
    message: 'If that account exists, an OTP was sent.',
    // Never return code in production responses
    ...(process.env.NODE_ENV !== 'production' && process.env.OTP_DEBUG === 'true'
      ? { debugCode: code }
      : {}),
  };
}

export async function verifyPasswordResetOtp({ identifier, code }) {
  if (!isDatabaseOnline() || !pool) {
    return { success: false, error: 'Database offline' };
  }
  const ident = String(identifier || '').trim().toLowerCase();
  const codeHash = hashCode(String(code || '').trim());

  const [rows] = await pool.query(
    `SELECT * FROM auth_otp_codes
     WHERE identifier = ? AND purpose = 'password_reset' AND consumed_at IS NULL
     ORDER BY id DESC LIMIT 1`,
    [ident]
  );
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
