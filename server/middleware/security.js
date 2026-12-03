import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

export function applySecurity(app) {
  app.use(
    helmet({
      contentSecurityPolicy: false, // SPA + Capacitor load mixed assets
      crossOriginEmbedderPolicy: false,
      // Avoid breaking Render health checks / Capacitor WebView
      originAgentCluster: false,
    })
  );
}

// Render sits behind a proxy; disable strict X-Forwarded-For validation so
 // health checks don't 500 and cause deploy rollback.
const rateLimitBase = {
  standardHeaders: true,
  legacyHeaders: false,
  validate: {
    xForwardedForHeader: false,
    trustProxy: false,
  },
};

/** General API limiter */
export const apiLimiter = rateLimit({
  ...rateLimitBase,
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MAX || 400),
  message: { success: false, error: 'Too many requests — try again later' },
});

/** Stricter limiter for login / register / OTP */
export const authLimiter = rateLimit({
  ...rateLimitBase,
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX || 40),
  message: { success: false, error: 'Too many auth attempts — try again in 15 minutes' },
});
