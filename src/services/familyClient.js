import { apiFetch } from './authService';

const PROFILE_CACHE = 'dobbypay_active_profile_v1';

export function readCachedKidsGate() {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_CACHE) || 'null');
  } catch {
    return null;
  }
}

export function writeCachedKidsGate(gate) {
  try {
    localStorage.setItem(PROFILE_CACHE, JSON.stringify(gate || null));
  } catch {}
}

export async function fetchFamilyProfiles() {
  const res = await apiFetch('/family/profiles');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load profiles');
  return data;
}

export async function fetchKidsGate() {
  try {
    const res = await apiFetch('/family/kids-gate');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed');
    writeCachedKidsGate(data.gate);
    return data.gate;
  } catch (err) {
    const cached = readCachedKidsGate();
    if (cached) return { ...cached, offline: true };
    throw err;
  }
}

export async function createFamilyProfile({ name, avatar, kids }) {
  const res = await apiFetch('/family/profiles', {
    method: 'POST',
    body: JSON.stringify({ name, avatar, kids }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Create failed');
  return data;
}

export async function switchFamilyProfile(profileId, pin) {
  const res = await apiFetch('/family/switch', {
    method: 'POST',
    body: JSON.stringify({ profileId, pin }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Switch failed');
  if (data.gate) writeCachedKidsGate(data.gate);
  return data;
}

export async function setFamilyPin(pin, currentPin) {
  const res = await apiFetch('/family/pin', {
    method: 'POST',
    body: JSON.stringify({ pin, currentPin }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'PIN failed');
  return data;
}

export async function verifyFamilyPin(pin) {
  const res = await apiFetch('/family/pin/verify', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Incorrect PIN');
  return data;
}

export async function updateProfileLimits(profileId, patch, pin) {
  const res = await apiFetch(`/family/profiles/${encodeURIComponent(profileId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ ...patch, pin }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Update failed');
  return data;
}

export async function fetchParentalSummary() {
  const res = await apiFetch('/family/parental/summary');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Summary failed');
  return data.kids || [];
}

export async function recordFamilyListen(payload) {
  try {
    const res = await apiFetch('/family/listen', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return await res.json().catch(() => ({}));
  } catch {
    return {};
  }
}
