import { verifyAccessToken } from '../services/jwtService.js';

export function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    req.auth = null;
    return next();
  }
  try {
    const payload = verifyAccessToken(token);
    req.auth = {
      userId: payload.sub,
      email: payload.email,
      role: payload.role,
      name: payload.name,
      deviceId: payload.deviceId,
    };
  } catch (_) {
    req.auth = null;
  }
  return next();
}

export function requireAuth(req, res, next) {
  optionalAuth(req, res, () => {
    if (!req.auth?.userId) {
      return res.status(401).json({ success: false, error: 'Unauthorized — login required' });
    }
    return next();
  });
}

export function requireStaff(req, res, next) {
  requireAuth(req, res, () => {
    const role = String(req.auth.role || '').toLowerCase();
    if (role !== 'admin' && role !== 'super_admin') {
      return res.status(403).json({ success: false, error: 'Staff access required' });
    }
    return next();
  });
}
