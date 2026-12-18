/**
 * Android Home-Screen Widget & MediaSession Bridge.
 * Syncs current song, artwork, and play/pause/next/like state to AndroidBridge & MediaSession.
 */

export function syncAndroidWidget({ track, isPlaying, isLiked = false, onLike }) {
  if (!track || typeof window === 'undefined') return;

  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.updateWidget === 'function') {
      window.AndroidBridge.updateWidget(
        JSON.stringify({
          title: track.title || 'DobbyPay Music',
          artist: track.artist || track.director || '',
          coverUrl: track.coverUrl || '',
          isPlaying: Boolean(isPlaying),
          isLiked: Boolean(isLiked),
        })
      );
    }
  } catch (_) {}

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      if (typeof onLike === 'function') {
        try {
          navigator.mediaSession.setActionHandler('like', () => onLike(track.id, track));
        } catch (_) {}
      }
    } catch (_) {}
  }
}
