const ACCESS_KEY = 'dobbypay_access_token';
const REFRESH_KEY = 'dobbypay_refresh_token';
const DEVICE_KEY = 'dobbypay_device_id';

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, String(value));
  } catch {
    /* ignore */
  }
}

export function getAccessToken() {
  return safeGet(ACCESS_KEY);
}

export function getRefreshToken() {
  return safeGet(REFRESH_KEY);
}

export function getOrCreateDeviceId() {
  let id = safeGet(DEVICE_KEY);
  if (id) return id;
  id = `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  safeSet(DEVICE_KEY, id);
  return id;
}

export function saveSessionTokens({ accessToken, refreshToken, deviceId } = {}) {
  if (accessToken) safeSet(ACCESS_KEY, accessToken);
  if (refreshToken) safeSet(REFRESH_KEY, refreshToken);
  if (deviceId) safeSet(DEVICE_KEY, deviceId);
}

export function clearSessionTokens() {
  safeSet(ACCESS_KEY, null);
  safeSet(REFRESH_KEY, null);
}

export function authHeaders(extra = {}) {
  const headers = { ...extra };
  const access = getAccessToken();
  if (access) headers.Authorization = `Bearer ${access}`;
  const deviceId = getOrCreateDeviceId();
  if (deviceId) headers['X-Device-Id'] = deviceId;
  return headers;
}
