import { saveTrackToPhone } from './phoneStorage';
import { apiFetch } from './authService';

const DOWNLOADS_META_KEY = 'dobbypay_smart_downloads_v1';
const DOWNLOAD_SETTINGS_KEY = 'dobbypay_download_settings_v1';
const CACHE_NAME = 'dobbypay-audio-offline-v1';
const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;

export function getDownloadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(DOWNLOAD_SETTINGS_KEY) || '{}');
    return {
      wifiOnly: Boolean(raw.wifiOnly),
      storageLimitMb: Number(raw.storageLimitMb) || 500,
      autoDownloadLiked: Boolean(raw.autoDownloadLiked),
      autoDownloadPlaylistIds: Array.isArray(raw.autoDownloadPlaylistIds) ? raw.autoDownloadPlaylistIds : [],
    };
  } catch {
    return { wifiOnly: false, storageLimitMb: 500, autoDownloadLiked: false, autoDownloadPlaylistIds: [] };
  }
}

export function saveDownloadSettings(settings) {
  try {
    localStorage.setItem(DOWNLOAD_SETTINGS_KEY, JSON.stringify(settings));
  } catch {}
}

export function getDownloadedItems() {
  try {
    const raw = JSON.parse(localStorage.getItem(DOWNLOADS_META_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveDownloadedItems(list) {
  try {
    localStorage.setItem(DOWNLOADS_META_KEY, JSON.stringify(list));
  } catch {}
}

export function getStorageUsageMb(items = getDownloadedItems()) {
  const bytes = items.reduce((acc, it) => acc + (Number(it.sizeBytes) || 0), 0);
  return Number((bytes / (1024 * 1024)).toFixed(2));
}

export function isWifiConnected() {
  try {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!conn) return true;
    if (conn.type === 'cellular') return false;
    return true;
  } catch {
    return true;
  }
}

export async function pruneUnusedDownloads() {
  const cutoff = Date.now() - SIXTY_DAYS_MS;
  const items = getDownloadedItems();
  const kept = [];
  const removed = [];
  for (const it of items) {
    const last = Number(it.lastPlayedAt || it.downloadedAt || Date.now());
    if (last < cutoff) removed.push(it);
    else kept.push(it);
  }
  if (removed.length > 0 && 'caches' in window) {
    try {
      const cache = await caches.open(CACHE_NAME);
      for (const r of removed) {
        if (r.audioUrl) await cache.delete(r.audioUrl);
      }
    } catch (_) {}
  }
  saveDownloadedItems(kept);
  return { removedCount: removed.length, items: kept };
}

export async function removeDownloadedTrack(trackId) {
  const items = getDownloadedItems();
  const target = items.find((i) => i.id === trackId);
  if (target?.audioUrl && 'caches' in window) {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.delete(target.audioUrl);
    } catch (_) {}
  }
  const next = items.filter((i) => i.id !== trackId);
  saveDownloadedItems(next);
  return next;
}

export async function deleteAllDownloads() {
  if ('caches' in window) {
    try { await caches.delete(CACHE_NAME); } catch (_) {}
  }
  saveDownloadedItems([]);
  return [];
}

export async function downloadTrackWithProgress(track, { onProgress, signal } = {}) {
  if (!track?.audioUrl) throw new Error('Track has no audio URL');
  const settings = getDownloadSettings();
  if (settings.wifiOnly && !isWifiConnected()) {
    throw new Error('Wi-Fi-only downloads enabled (cellular connection detected)');
  }

  const currentItems = getDownloadedItems();
  // Enforce Premium unlimited-downloads entitlement (cached offline-safe)
  try {
    const cached = JSON.parse(localStorage.getItem('dobbypay_entitlements_cache_v1') || 'null');
    const perks = cached?.entitlements?.perks;
    if (perks && !perks.unlimitedDownloads && currentItems.length >= 10) {
      throw new Error('Free plan download limit reached (10). Upgrade Premium for unlimited downloads.');
    }
  } catch (err) {
    if (String(err?.message || '').includes('download limit')) throw err;
  }
  if (getStorageUsageMb(currentItems) >= settings.storageLimitMb) {
    throw new Error(`Storage limit (${settings.storageLimitMb} MB) reached`);
  }

  const resp = await fetch(track.audioUrl, { signal });
  if (!resp.ok) throw new Error(`Download failed (${resp.status})`);

  const total = Number(resp.headers.get('content-length') || 0);
  const reader = resp.body?.getReader?.();
  let received = 0;
  const chunks = [];

  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      if (onProgress) {
        const pct = total > 0 ? Math.min(99, Math.round((received / total) * 100)) : 50;
        onProgress(pct);
      }
    }
  } else {
    const buf = await resp.arrayBuffer();
    chunks.push(new Uint8Array(buf));
    received = buf.byteLength;
  }

  const blob = new Blob(chunks, { type: resp.headers.get('content-type') || 'audio/mpeg' });
  if ('caches' in window) {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(track.audioUrl, new Response(blob));
    } catch (_) {}
  }

  saveTrackToPhone(track);
  const next = [
    {
      ...track,
      sizeBytes: received || 3500000,
      downloadedAt: Date.now(),
      lastPlayedAt: Date.now(),
    },
    ...currentItems.filter((i) => i.id !== track.id),
  ];
  saveDownloadedItems(next);
  if (onProgress) onProgress(100);

  apiFetch('analytics/event', {
    method: 'POST',
    body: JSON.stringify({ type: 'download_complete' }),
  }).catch(() => {});

  return next;
}
