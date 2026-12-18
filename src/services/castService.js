/**
 * Cast & Connect — Chromecast (Cast SDK), Remote Playback API, Bluetooth label,
 * and Capacitor/Android bridge hooks. DLNA discovery is best-effort / listed as limited.
 */
import { apiFetch } from './authService';
import { getConnectedBluetoothDeviceName } from './bluetoothAudio';

let castContext = null;
let remotePlayback = null;

export function isCastSupported() {
  return typeof window !== 'undefined' && (
    !!window.chrome?.cast ||
    !!window.cast ||
    typeof HTMLMediaElement !== 'undefined'
  );
}

export async function loadCastSdk() {
  if (typeof window === 'undefined') return false;
  if (window.cast?.framework) return true;
  return new Promise((resolve) => {
    window.__onGCastApiAvailable = (isAvailable) => resolve(!!isAvailable);
    if (document.getElementById('google-cast-sdk')) {
      resolve(!!window.cast?.framework);
      return;
    }
    const s = document.createElement('script');
    s.id = 'google-cast-sdk';
    s.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
    s.async = true;
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
    setTimeout(() => resolve(!!window.cast?.framework), 4000);
  });
}

export async function initCastContext() {
  const ok = await loadCastSdk();
  if (!ok || !window.cast?.framework) return null;
  const context = window.cast.framework.CastContext.getInstance();
  context.setOptions({
    receiverApplicationId: window.chrome?.cast?.media?.DEFAULT_MEDIA_RECEIVER_APP_ID
      || 'CC1AD845',
    autoJoinPolicy: window.chrome?.cast?.AutoJoinPolicy?.ORIGIN_SCOPED,
  });
  castContext = context;
  return context;
}

export async function discoverDevices(audioEl) {
  const devices = [];

  // Local device always available
  devices.push({
    id: 'local',
    name: 'This device',
    type: 'local',
    status: 'available',
  });

  // Bluetooth sink (Android/WebView label)
  try {
    const bt = await getConnectedBluetoothDeviceName();
    const name = typeof bt === 'string' ? bt : '';
    if (name) {
      devices.push({
        id: 'bluetooth',
        name,
        type: 'bluetooth',
        status: 'connected_output',
      });
    }
  } catch {}

  // Remote Playback API
  try {
    if (audioEl && 'remote' in audioEl) {
      remotePlayback = audioEl.remote;
      if (remotePlayback.state !== 'unavailable') {
        devices.push({
          id: 'remote-playback',
          name: 'Remote playback device',
          type: 'remote_playback',
          status: remotePlayback.state || 'available',
        });
      }
    }
  } catch {}

  // Chromecast
  try {
    const ctx = await initCastContext();
    if (ctx) {
      const state = ctx.getCastState?.();
      devices.push({
        id: 'chromecast',
        name: state === 'CONNECTED' ? (ctx.getCurrentSession()?.getCastDevice()?.friendlyName || 'Chromecast') : 'Chromecast / Cast device',
        type: 'chromecast',
        status: state === 'CONNECTED' ? 'connected' : 'available',
      });
    }
  } catch {}

  // Android native bridge (optional)
  try {
    if (window.AndroidCast?.listDevices) {
      const raw = window.AndroidCast.listDevices();
      const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
      (list || []).forEach((d) => {
        devices.push({
          id: d.id || `android-${d.name}`,
          name: d.name || 'Cast device',
          type: d.type || 'android_cast',
          status: d.status || 'available',
        });
      });
    }
  } catch {}

  // DLNA placeholder — discovery is limited in browser WebViews
  devices.push({
    id: 'dlna-hint',
    name: 'DLNA / UPnP (limited on mobile WebView)',
    type: 'dlna',
    status: 'limited',
  });

  return devices;
}

export async function connectDevice(device, { audioEl, track, position = 0, volume = 1 } = {}) {
  if (!device || device.id === 'local') {
    await disconnectDevice(audioEl);
    return { ok: true, device: { id: 'local', name: 'This device', type: 'local' } };
  }

  if (device.type === 'remote_playback' && audioEl?.remote) {
    try {
      await audioEl.remote.prompt();
      await reportCastSession();
      return { ok: true, device };
    } catch (err) {
      return { ok: false, error: err.message || 'Remote playback cancelled' };
    }
  }

  if (device.type === 'chromecast') {
    const ctx = await initCastContext();
    if (!ctx) return { ok: false, error: 'Cast SDK unavailable' };
    try {
      await ctx.requestSession();
      const session = ctx.getCurrentSession();
      if (session && track?.audioUrl) {
        const mediaInfo = new window.chrome.cast.media.MediaInfo(track.audioUrl, 'audio/mpeg');
        mediaInfo.metadata = new window.chrome.cast.media.MusicTrackMediaMetadata();
        mediaInfo.metadata.title = track.title || 'Track';
        mediaInfo.metadata.artist = track.artist || '';
        if (track.coverUrl || track.cover) {
          mediaInfo.metadata.images = [{ url: track.coverUrl || track.cover }];
        }
        const req = new window.chrome.cast.media.LoadRequest(mediaInfo);
        req.currentTime = position || 0;
        req.autoplay = true;
        await session.loadMedia(req);
      }
      try { session.setVolume(volume); } catch {}
      await reportCastSession();
      return { ok: true, device: { ...device, name: session?.getCastDevice()?.friendlyName || device.name } };
    } catch (err) {
      return { ok: false, error: err.message || 'Cast failed' };
    }
  }

  if (device.type === 'android_cast' && window.AndroidCast?.connect) {
    try {
      window.AndroidCast.connect(device.id, JSON.stringify({
        title: track?.title,
        artist: track?.artist,
        audioUrl: track?.audioUrl,
        position,
        volume,
      }));
      await reportCastSession();
      return { ok: true, device };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  if (device.type === 'bluetooth') {
    return { ok: true, device, note: 'Audio is routing to the paired Bluetooth sink.' };
  }

  if (device.type === 'dlna') {
    return { ok: false, error: 'DLNA discovery is limited in this WebView. Use Chromecast or Bluetooth.' };
  }

  return { ok: false, error: 'Unsupported device' };
}

export async function disconnectDevice(audioEl) {
  try {
    if (audioEl?.remote?.state === 'connected') {
      await audioEl.remote.cancelWatchAvailability?.();
    }
  } catch {}
  try {
    const ctx = castContext || window.cast?.framework?.CastContext?.getInstance?.();
    const session = ctx?.getCurrentSession?.();
    if (session) await session.endSession(true);
  } catch {}
  try {
    window.AndroidCast?.disconnect?.();
  } catch {}
  return { ok: true, device: { id: 'local', name: 'This device', type: 'local' } };
}

export function setCastVolume(level) {
  try {
    const ctx = castContext || window.cast?.framework?.CastContext?.getInstance?.();
    const session = ctx?.getCurrentSession?.();
    if (session) {
      session.setVolume(Math.max(0, Math.min(1, Number(level) || 0)));
      return true;
    }
  } catch {}
  try {
    window.AndroidCast?.setVolume?.(Number(level) || 0);
    return true;
  } catch {}
  return false;
}

export function transferLocalToCast({ audioEl, track, position, playing }) {
  // Seamless handoff: pause local decode while cast loads same position
  try {
    if (audioEl && !audioEl.paused) audioEl.pause();
  } catch {}
  return connectDevice(
    { id: 'chromecast', type: 'chromecast', name: 'Chromecast' },
    { audioEl, track, position, volume: audioEl?.volume ?? 1 }
  ).then(async (res) => {
    if (res.ok && playing === false) {
      try {
        const session = castContext?.getCurrentSession?.();
        const media = session?.getMediaSession?.();
        media?.pause?.();
      } catch {}
    }
    return res;
  });
}

async function reportCastSession() {
  try {
    await apiFetch('/cast/session', { method: 'POST', body: '{}' });
  } catch {}
}
