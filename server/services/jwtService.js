import crypto from 'crypto';
import jwt from 'jsonwebtoken';

const ACCESS_TTL = process.env.JWT_ACCESS_TTL || '15m';
const REFRESH_DAYS = Number(process.env.JWT_REFRESH_DAYS || 30);

function secret() {
  const s = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
  if (s && String(s).length >= 16) return String(s);
  // Dev fallback — set JWT_SECRET in production
  return 'dobbypay-dev-jwt-secret-change-me';
}

export function hashToken(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

export function newDeviceId() {
  return crypto.randomBytes(16).toString('hex');
}

export function newRefreshToken() {
  return crypto.randomBytes(48).toString('hex');
}

export function signAccessToken(user, deviceId) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      name: user.name || user.username,
      deviceId,
      typ: 'access',
    },
    secret(),
    { expiresIn: ACCESS_TTL }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, secret());
}

export function refreshExpiryDate() {
  const d = new Date();
  d.setDate(d.getDate() + (Number.isFinite(REFRESH_DAYS) ? REFRESH_DAYS : 30));
  return d;
}

export function getTokenTtls() {
  return { accessTtl: ACCESS_TTL, refreshDays: REFRESH_DAYS };
}
