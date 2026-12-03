import React, { useEffect, useRef, useState } from 'react';
import { X, ExternalLink, Film } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';

function loadYouTubeApi() {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  return new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') prev();
      resolve(window.YT);
    };
    if (!document.getElementById('youtube-iframe-api')) {
      const tag = document.createElement('script');
      tag.id = 'youtube-iframe-api';
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.onerror = () => reject(new Error('YouTube API failed to load'));
      document.body.appendChild(tag);
    }
    // Already loading
    const wait = setInterval(() => {
      if (window.YT?.Player) {
        clearInterval(wait);
        resolve(window.YT);
      }
    }, 200);
    setTimeout(() => {
      clearInterval(wait);
      if (!window.YT?.Player) reject(new Error('YouTube API timeout'));
    }, 12000);
  });
}

/**
 * Music video overlay — YouTube embed with position sync so close/reopen
 * resumes like audio songs (phone + browser localStorage).
 */
export default function VideoPlayerModal() {
  const {
    showVideoPlayer,
    videoMeta,
    videoPosition,
    closeVideoPlayer,
    persistVideoProgress,
    currentTrack,
  } = usePlayer();

  const hostRef = useRef(null);
  const playerRef = useRef(null);
  const pollRef = useRef(null);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!showVideoPlayer || !videoMeta?.videoId || !hostRef.current) return undefined;

    let cancelled = false;
    setError(null);
    setReady(false);

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !hostRef.current) return;
        // Clear previous iframe node
        hostRef.current.innerHTML = '';
        const mount = document.createElement('div');
        mount.id = `yt-player-${videoMeta.videoId}`;
        hostRef.current.appendChild(mount);

        const start = Math.max(0, Math.floor(Number(videoPosition) || 0));
        playerRef.current = new YT.Player(mount.id, {
          videoId: videoMeta.videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 1,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            start,
            origin: window.location.origin,
          },
          events: {
            onReady: (e) => {
              if (cancelled) return;
              setReady(true);
              try {
                if (start > 0) e.target.seekTo(start, true);
                e.target.playVideo();
              } catch (_) {}
            },
            onStateChange: (e) => {
              // 0 = ended
              if (e.data === 0) {
                persistVideoProgress?.(0, false);
              }
            },
            onError: () => {
              setError('This video cannot play here. Open on YouTube instead.');
            },
          },
        });

        pollRef.current = setInterval(() => {
          try {
            const p = playerRef.current;
            if (!p?.getCurrentTime) return;
            const t = p.getCurrentTime();
            const state = p.getPlayerState?.();
            // 1 playing, 2 paused
            if (typeof t === 'number' && Number.isFinite(t)) {
              persistVideoProgress?.(t, state === 1);
            }
          } catch (_) {}
        }, 2500);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Video player failed');
      });

    return () => {
      cancelled = true;
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = null;
      try {
        const p = playerRef.current;
        if (p?.getCurrentTime) {
          const t = p.getCurrentTime();
          persistVideoProgress?.(t, false);
        }
        p?.destroy?.();
      } catch (_) {}
      playerRef.current = null;
    };
  }, [showVideoPlayer, videoMeta?.videoId]);

  if (!showVideoPlayer || !videoMeta) return null;

  const title = videoMeta.title || currentTrack?.title || 'Music video';
  const watchUrl =
    videoMeta.watchUrl ||
    (videoMeta.videoId ? `https://www.youtube.com/watch?v=${videoMeta.videoId}` : '');

  return (
    <div className="video-player-overlay" role="dialog" aria-label="Music video">
      <div className="video-player-sheet">
        <div className="video-player-topbar">
          <div className="video-player-heading">
            <Film size={18} />
            <div>
              <strong>Music Video</strong>
              <span>{title}</span>
            </div>
          </div>
          <div className="video-player-actions">
            {watchUrl ? (
              <a
                href={watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="video-player-icon-btn"
                title="Open on YouTube"
              >
                <ExternalLink size={18} />
              </a>
            ) : null}
            <button
              type="button"
              className="video-player-icon-btn"
              onClick={() => closeVideoPlayer()}
              title="Close video (progress saved)"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="video-player-frame-wrap">
          <div ref={hostRef} className="video-player-frame" />
          {!ready && !error ? (
            <div className="video-player-loading">Loading video…</div>
          ) : null}
          {error ? (
            <div className="video-player-error">
              <p>{error}</p>
              {watchUrl ? (
                <a href={watchUrl} target="_blank" rel="noopener noreferrer">
                  Watch on YouTube
                </a>
              ) : null}
            </div>
          ) : null}
        </div>

        <p className="video-player-hint">
          Close the phone or browser anytime — reopen to resume this video from the same spot (same as songs).
        </p>
      </div>
    </div>
  );
}
