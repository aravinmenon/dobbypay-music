import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

export function applySecurity(app) {
  app.use(
    helmet({
      contentSecurityPolicy: false, // SPA + Capacitor load mixed assets
      crossOriginEmbedderPolicy: false,
    })
  );
}

/** General API limiter */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MAX || 400),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many requests — try again later' },
});

/** Stricter limiter for login / register / OTP */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX || 40),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many auth attempts — try again in 15 minutes' },
});
