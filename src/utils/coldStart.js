import { getApiBase } from '../services/authService';

const PING_KEY = 'dobbypay_last_ping_ok';

/**
 * Wake Render free-tier dyno with retries + exponential backoff.
 */
export async function ensureApiAwake({
  maxAttempts = 5,
  baseDelayMs = 1200,
  onStatus,
} = {}) {
  const base = getApiBase();
  const pingUrl = `${String(base).replace(/\/$/, '')}/ping`;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (typeof onStatus === 'function') {
      onStatus({
        attempt,
        maxAttempts,
        message:
          attempt === 1
            ? 'Connecting to cloud API…'
            : `API waking up (attempt ${attempt}/${maxAttempts})…`,
      });
    }
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      const res = await fetch(pingUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        try {
          localStorage.setItem(PING_KEY, String(Date.now()));
        } catch {
          /* ignore */
        }
        if (typeof onStatus === 'function') {
          onStatus({ attempt, maxAttempts, message: 'API ready', ready: true });
        }
        return { ok: true, attempt };
      }
    } catch (_) {
      /* retry */
    }
    const delay = baseDelayMs * Math.min(attempt, 4);
    await new Promise((r) => setTimeout(r, delay));
  }

  if (typeof onStatus === 'function') {
    onStatus({
      attempt: maxAttempts,
      maxAttempts,
      message: 'API still cold — retries will continue in the background',
      ready: false,
    });
  }
  return { ok: false, attempt: maxAttempts };
}

/** Background keep-alive every ~4 minutes while the tab is open */
export function startKeepAlivePing(intervalMs = 4 * 60 * 1000) {
  const tick = () => {
    ensureApiAwake({ maxAttempts: 2, baseDelayMs: 800 }).catch(() => {});
  };
  tick();
  const id = setInterval(tick, intervalMs);
  return () => clearInterval(id);
}
