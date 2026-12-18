import { apiFetch } from './authService';
import { fetchSaavnLyrics, lyricsPayloadToLines } from './saavnClient';
import { getCachedLyrics, saveLyricsOffline } from './phoneStorage';

export async function resolveTrackLyrics(track) {
  if (!track) return { synced: false, lines: [], source: 'none' };

  // 1. Embedded track lyrics
  if (Array.isArray(track.lyrics) && track.lyrics.length > 0) {
    return { synced: true, lines: track.lyrics, source: 'embedded' };
  }

  // 2. Offline phone storage cache
  const cached = getCachedLyrics(track);
  if (cached && Array.isArray(cached.lines) && cached.lines.length > 0) {
    return { synced: cached.synced, lines: cached.lines, source: 'offline-cache' };
  }

  // 3. Backend /api/lyrics (LRC + JioSaavn fallback)
  try {
    const params = new URLSearchParams();
    if (track.saavnId) params.set('saavnId', String(track.saavnId));
    if (track.title) params.set('title', String(track.title));
    if (track.artist) params.set('artist', String(track.artist));
    const res = await apiFetch(`lyrics?${params.toString()}`);
    if (res && res.ok) {
      const data = await res.json().catch(() => null);
      if (data && Array.isArray(data.lines) && data.lines.length > 0) {
        const result = { synced: Boolean(data.synced), lines: data.lines, source: 'backend' };
        saveLyricsOffline(track, result);
        return result;
      }
    }
  } catch (_) {}

  // 4. Direct JioSaavn client fallback
  if (track.saavnId) {
    try {
      const payload = await fetchSaavnLyrics(track.saavnId);
      const lines = lyricsPayloadToLines(payload);
      if (Array.isArray(lines) && lines.length > 0) {
        const result = { synced: false, lines, source: 'saavn' };
        saveLyricsOffline(track, result);
        return result;
      }
    } catch (_) {}
  }

  return { synced: false, lines: [], source: 'none' };
}

export function trackLyricsViewEvent() {
  apiFetch('analytics/event', {
    method: 'POST',
    body: JSON.stringify({ type: 'lyrics_view' }),
  }).catch(() => {});
}
