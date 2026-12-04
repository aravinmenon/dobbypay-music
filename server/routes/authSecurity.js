import { body, validationResult } from 'express-validator';
import pool, { isDatabaseOnline } from '../db.js';
import bcrypt from 'bcryptjs';
import { requireAuth } from '../middleware/authJwt.js';
import { authLimiter } from '../middleware/security.js';
import {
  hashToken,
  newDeviceId,
  newRefreshToken,
  signAccessToken,
  refreshExpiryDate,
  getTokenTtls,
} from '../services/jwtService.js';
import { issuePasswordResetOtp, verifyPasswordResetOtp } from '../services/otpService.js';
import { writeAuditLog } from '../services/auditService.js';
import { normalizeWhatsAppPhone } from '../whatsappService.js';

function clientIp(req) {
  return (
    req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    null
  );
}

function digitsOnly(value) {
  return String(value || '').replace(/\D/g, '');
}

function looksLikePhone(value) {
  const digits = digitsOnly(value);
  return digits.length >= 10 && digits.length <= 15;
}

async function findUserForPasswordReset(identifier, channel) {
  const raw = String(identifier || '').trim();
  if (!raw || !pool) return null;

  const preferPhone = String(channel || '').toLowerCase() === 'whatsapp' || looksLikePhone(raw);

  if (preferPhone) {
    const phoneDigits = digitsOnly(raw);
    const last10 = phoneDigits.slice(-10);
    const [rows] = await pool.query(
      `SELECT id, name, email, phone, status FROM users
       WHERE REPLACE(REPLACE(REPLACE(REPLACE(IFNULL(phone,''), '+', ''), ' ', ''), '-', ''), '(', '') LIKE ?
          OR REPLACE(REPLACE(REPLACE(IFNULL(phone,''), '+', ''), ' ', ''), '-', '') = ?
       LIMIT 1`,
      [`%${last10}`, phoneDigits]
    );
    if (rows?.[0]) return rows[0];
  }

  const ident = raw.toLowerCase();
  const [rows] = await pool.query(
    `SELECT id, name, email, phone, status FROM users
     WHERE LOWER(email) = ? OR LOWER(name) = ? LIMIT 1`,
    [ident, ident]
  );
  return rows?.[0] || null;
}

function validate(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, error: errors.array()[0]?.msg || 'Validation failed' });
    return false;
  }
  return true;
}

/**
 * Issue access + refresh tokens and upsert device row.
 * Backward compatible — call after successful login.
 */
export async function issueSessionTokens(req, user, deviceHints = {}) {
  if (!isDatabaseOnline() || !pool || !user?.id) {
    return {
      accessToken: null,
      refreshToken: null,
      deviceId: deviceHints.deviceId || null,
      ...getTokenTtls(),
    };
  }

  const deviceId = String(deviceHints.deviceId || newDeviceId()).slice(0, 64);
  const deviceName = String(deviceHints.deviceName || 'Web browser').slice(0, 128);
  const platform = String(deviceHints.platform || 'web').slice(0, 64);
  const ua = String(req.headers['user-agent'] || '').slice(0, 512);
  const ip = clientIp(req);

  const refreshRaw = newRefreshToken();
  const refreshHash = hashToken(refreshRaw);
  const expiresAt = refreshExpiryDate();
  const accessToken = signAccessToken(user, deviceId);

  await pool.query(
    `INSERT INTO auth_devices (user_id, device_id, device_name, platform, user_agent, last_ip, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       device_name = VALUES(device_name),
       platform = VALUES(platform),
       user_agent = VALUES(user_agent),
       last_ip = VALUES(last_ip),
       last_seen_at = NOW()`,
    [user.id, deviceId, deviceName, platform, ua, ip]
  );

  await pool.query(
    `INSERT INTO auth_refresh_tokens
      (user_id, device_id, token_hash, user_agent, ip_address, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [user.id, deviceId, refreshHash, ua, ip, expiresAt]
  );

  return {
    accessToken,
    refreshToken: refreshRaw,
    deviceId,
    tokenType: 'Bearer',
    ...getTokenTtls(),
  };
}

export function registerAuthSecurityRoutes(app) {
  app.post(
    '/api/auth/refresh',
    authLimiter,
    body('refreshToken').isString().isLength({ min: 20 }).withMessage('refreshToken required'),
    body('deviceId').optional().isString(),
    async (req, res) => {
      if (!validate(req, res)) return;
      try {
        if (!isDatabaseOnline() || !pool) {
          return res.status(503).json({ success: false, error: 'Database offline' });
        }
        const refreshHash = hashToken(req.body.refreshToken);
        const [rows] = await pool.query(
          `SELECT * FROM auth_refresh_tokens
           WHERE token_hash = ? AND revoked_at IS NULL LIMIT 1`,
          [refreshHash]
        );
        const row = rows?.[0];
        if (!row) return res.status(401).json({ success: false, error: 'Invalid refresh token' });
        if (new Date(row.expires_at).getTime() < Date.now()) {
          return res.status(401).json({ success: false, error: 'Refresh token expired' });
        }

        const [users] = await pool.query(
          `SELECT id, name, email, role, status FROM users WHERE id = ? LIMIT 1`,
          [row.user_id]
        );
        const user = users?.[0];
        if (!user || user.status === 'suspended') {
          return res.status(401).json({ success: false, error: 'User not active' });
        }

        // Rotate refresh token
        await pool.query(`UPDATE auth_refresh_tokens SET revoked_at = NOW() WHERE id = ?`, [row.id]);
        const tokens = await issueSessionTokens(req, user, {
          deviceId: req.body.deviceId || row.device_id,
        });

        return res.json({
          success: true,
          ...tokens,
          user: {
            id: user.id,
            name: user.name,
            username: user.name,
            email: user.email,
            role: user.role,
            status: user.status,
          },
        });
      } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
      }
    }
  );

  app.post('/api/auth/logout', requireAuth, async (req, res) => {
    try {
      if (isDatabaseOnline() && pool) {
        if (req.body?.refreshToken) {
          await pool.query(
            `UPDATE auth_refresh_tokens SET revoked_at = NOW()
             WHERE token_hash = ? AND user_id = ?`,
            [hashToken(req.body.refreshToken), req.auth.userId]
          );
        } else if (req.auth.deviceId) {
          await pool.query(
            `UPDATE auth_refresh_tokens SET revoked_at = NOW()
             WHERE user_id = ? AND device_id = ? AND revoked_at IS NULL`,
            [req.auth.userId, req.auth.deviceId]
          );
        }
      }
      return res.json({ success: true, message: 'Logged out' });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/auth/logout-all', requireAuth, async (req, res) => {
    try {
      if (isDatabaseOnline() && pool) {
        await pool.query(
          `UPDATE auth_refresh_tokens SET revoked_at = NOW()
           WHERE user_id = ? AND revoked_at IS NULL`,
          [req.auth.userId]
        );
      }
      await writeAuditLog({
        actorUserId: req.auth.userId,
        actorName: req.auth.name,
        actorRole: req.auth.role,
        action: 'logout_all_devices',
        ipAddress: clientIp(req),
      });
      return res.json({ success: true, message: 'Logged out from all devices' });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/auth/devices', requireAuth, async (req, res) => {
    try {
      if (!isDatabaseOnline() || !pool) {
        return res.json({ success: true, devices: [] });
      }
      const [devices] = await pool.query(
        `SELECT d.device_id, d.device_name, d.platform, d.user_agent, d.last_ip, d.last_seen_at, d.created_at,
                (SELECT COUNT(*) FROM auth_refresh_tokens t
                 WHERE t.user_id = d.user_id AND t.device_id = d.device_id
                   AND t.revoked_at IS NULL AND t.expires_at > NOW()) AS active_sessions
         FROM auth_devices d
         WHERE d.user_id = ?
         ORDER BY d.last_seen_at DESC`,
        [req.auth.userId]
      );
      return res.json({
        success: true,
        currentDeviceId: req.auth.deviceId || null,
        devices: devices || [],
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.delete('/api/auth/devices/:deviceId', requireAuth, async (req, res) => {
    try {
      const deviceId = String(req.params.deviceId || '');
      if (!deviceId) return res.status(400).json({ success: false, error: 'deviceId required' });
      if (isDatabaseOnline() && pool) {
        await pool.query(
          `UPDATE auth_refresh_tokens SET revoked_at = NOW()
           WHERE user_id = ? AND device_id = ? AND revoked_at IS NULL`,
          [req.auth.userId, deviceId]
        );
      }
      return res.json({ success: true, message: 'Device sessions revoked' });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post(
    '/api/auth/forgot-password',
    authLimiter,
    body('identifier').isString().trim().notEmpty().withMessage('Email, username, or mobile number required'),
    body('channel').optional().isIn(['email', 'whatsapp']),
    async (req, res) => {
      if (!validate(req, res)) return;
      try {
        const channel = String(req.body.channel || 'email').toLowerCase();
        const generic = {
          success: true,
          message:
            channel === 'whatsapp'
              ? 'If that mobile is registered, an OTP was sent on WhatsApp.'
              : 'If that account exists, an OTP was sent.',
        };
        if (!isDatabaseOnline() || !pool) {
          return res.json(generic);
        }

        const user = await findUserForPasswordReset(req.body.identifier, channel);
        if (!user) return res.json(generic);

        if (channel === 'whatsapp' && !normalizeWhatsAppPhone(user.phone)) {
          return res.status(400).json({
            success: false,
            error: 'No mobile number on this account. Use email OTP instead.',
          });
        }

        const result = await issuePasswordResetOtp({
          user,
          channel,
        });
        const resetIdentifier = String(user.email || user.name || '')
          .trim()
          .toLowerCase();

        if (result?.success === false) {
          return res.status(502).json({
            success: false,
            error: result.error || 'Could not deliver OTP',
            channel: result.channel || channel,
            resetIdentifier,
            ...(result.debugCode ? { debugCode: result.debugCode } : {}),
          });
        }

        return res.json({
          ...generic,
          message: result.message || generic.message,
          channel: result.channel,
          provider: result.provider,
          resetIdentifier,
          ...(result.debugCode ? { debugCode: result.debugCode } : {}),
        });
      } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
      }
    }
  );

  app.post(
    '/api/auth/reset-password',
    authLimiter,
    body('identifier').isString().trim().notEmpty(),
    body('code').isString().isLength({ min: 4, max: 8 }),
    body('newPassword').isString().isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    async (req, res) => {
      if (!validate(req, res)) return;
      try {
        if (!isDatabaseOnline() || !pool) {
          return res.status(503).json({ success: false, error: 'Database offline' });
        }
        const verified = await verifyPasswordResetOtp({
          identifier: req.body.identifier,
          code: req.body.code,
        });
        if (!verified.success) {
          return res.status(400).json({ success: false, error: verified.error });
        }

        const hash = bcrypt.hashSync(String(req.body.newPassword), 10);
        await pool.query(`UPDATE users SET password_hash = ? WHERE id = ?`, [
          hash,
          verified.userId,
        ]);
        // Revoke all sessions after password change
        await pool.query(
          `UPDATE auth_refresh_tokens SET revoked_at = NOW()
           WHERE user_id = ? AND revoked_at IS NULL`,
          [verified.userId]
        );
        await writeAuditLog({
          actorUserId: verified.userId,
          actorName: verified.identifier,
          action: 'password_reset',
          targetUserId: verified.userId,
          targetEmail: verified.identifier,
          ipAddress: clientIp(req),
        });
        return res.json({ success: true, message: 'Password updated. Please sign in.' });
      } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
      }
    }
  );

  app.get('/api/admin/audit-log', requireAuth, async (req, res) => {
    try {
      const role = String(req.auth.role || '').toLowerCase();
      if (role !== 'admin' && role !== 'super_admin') {
        return res.status(403).json({ success: false, error: 'Staff only' });
      }
      if (!isDatabaseOnline() || !pool) {
        return res.json({ success: true, entries: [] });
      }
      const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
      const [rows] = await pool.query(
        `SELECT id, actor_user_id, actor_name, actor_role, action, target_user_id, target_email, meta_json, ip_address, created_at
         FROM admin_audit_log ORDER BY id DESC LIMIT ?`,
        [limit]
      );
      return res.json({ success: true, entries: rows || [] });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });
}
