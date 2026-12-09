import React, { useEffect, useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, Tv, Volume2, Search } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { apiFetch } from '../services/authService';
import { searchSongsFromApi } from '../services/musicApi';

export default function VideosView() {
  const {
    queue,
    currentTrack,
    isPlaying,
    playTrack,
    togglePlay,
    nextTrack,
    prevTrack,
    audioRef,
  } = usePlayer();

  const [videoId, setVideoId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [screenOffMode, setScreenOffMode] = useState(false);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const displayList = searchResults.length > 0 ? searchResults : (queue || []);

  // 1. Fetch real YouTube video whenever currentTrack changes
  useEffect(() => {
    if (!currentTrack?.title) return;
    let active = true;
    setLoading(true);

    const q = `${currentTrack.title} ${currentTrack.artist || ''}`.trim();
    apiFetch(`video/search?q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setVideoId(data?.videoId || null);
      })
      .catch(() => {
        if (active) setVideoId(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentTrack?.id, currentTrack?.title, currentTrack?.artist]);

  // 2. Screen-Off / Background Audio Continuity
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        setScreenOffMode(true);
        if (audioRef?.current && currentTrack?.audioUrl) {
          audioRef.current.play().catch(() => {});
        }
      } else {
        setScreenOffMode(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [audioRef, currentTrack]);

  // 3. Lock-screen Play / Pause / Next / Previous controls (Media Session API)
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist || 'Dobby Music',
        artwork: currentTrack.coverUrl
          ? [{ src: currentTrack.coverUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.setActionHandler('play', () => togglePlay());
      navigator.mediaSession.setActionHandler('pause', () => togglePlay());
      navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack());
      navigator.mediaSession.setActionHandler('previoustrack', () => prevTrack());
    } catch {
      /* ignore unsupported browsers */
    }
  }, [currentTrack, togglePlay, nextTrack, prevTrack]);

  const handleSearch = async (e) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const songs = await searchSongsFromApi(q, 20, 'all');
      setSearchResults(songs || []);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div style={{ padding: '20px 20px 110px', maxWidth: 1020, margin: '0 auto' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
        <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
          <Tv size={22} color="var(--spotify-green)" /> Music Videos
        </h2>

        <form onSubmit={handleSearch} style={{ display: 'flex', gap: 8, flex: '1 1 260px', maxWidth: 420 }}>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any video song (e.g. Jailer 2)..."
            style={{
              flex: 1,
              padding: '9px 14px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'rgba(255,255,255,0.06)',
              color: 'var(--text-main)',
              outline: 'none',
            }}
          />
          <button
            type="submit"
            disabled={searching}
            style={{
              padding: '9px 16px',
              borderRadius: 999,
              border: 0,
              background: 'var(--spotify-green)',
              color: '#000',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Search size={15} /> {searching ? '…' : 'Search'}
          </button>
        </form>
      </div>

      {/* Video Player */}
      <div style={{ borderRadius: 16, overflow: 'hidden', background: '#000', aspectRatio: '16/9', position: 'relative', border: '1px solid rgba(255,255,255,0.1)' }}>
        {loading ? (
          <div style={{ display: 'grid', placeItems: 'center', height: '100%', color: '#aaa' }}>
            Loading video for {currentTrack?.title}…
          </div>
        ) : videoId && !screenOffMode ? (
          <iframe
            title={currentTrack?.title || 'Music Video'}
            src={`https://www.youtube.com/embed/${videoId}?autoplay=${isPlaying ? 1 : 0}&rel=0`}
            style={{ width: '100%', height: '100%', border: 0 }}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#aaa', gap: 10, padding: 20, textAlign: 'center' }}>
            <Volume2 size={34} color="var(--spotify-green)" />
            <div style={{ fontWeight: 700, color: '#fff' }}>
              {screenOffMode
                ? `Playing "${currentTrack?.title || 'audio'}" in background…`
                : currentTrack?.title
                  ? `Video unavailable — audio playing for "${currentTrack.title}"`
                  : 'Select a song below to watch its video'}
            </div>
          </div>
        )}
      </div>

      {/* Player Controls: Prev / Play-Pause / Next */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20, margin: '18px 0 22px' }}>
        <button
          type="button"
          onClick={prevTrack}
          title="Previous"
          style={{ background: 'rgba(255,255,255,0.08)', border: 0, color: '#fff', width: 42, height: 42, borderRadius: '50%', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
        >
          <SkipBack size={20} />
        </button>
        <button
          type="button"
          onClick={togglePlay}
          title={isPlaying ? 'Pause' : 'Continue'}
          style={{ width: 54, height: 54, borderRadius: '50%', background: 'var(--spotify-green)', color: '#000', border: 0, display: 'grid', placeItems: 'center', cursor: 'pointer' }}
        >
          {isPlaying ? <Pause size={24} /> : <Play size={24} />}
        </button>
        <button
          type="button"
          onClick={nextTrack}
          title="Next"
          style={{ background: 'rgba(255,255,255,0.08)', border: 0, color: '#fff', width: 42, height: 42, borderRadius: '50%', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
        >
          <SkipForward size={20} />
        </button>
      </div>

      {/* Video Queue / Search List */}
      <div style={{ display: 'grid', gap: 8 }}>
        {displayList.map((track) => {
          const isCurrent = currentTrack?.id === track.id;
          return (
            <button
              key={track.id}
              type="button"
              onClick={() => playTrack(track, displayList)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: 10,
                borderRadius: 12,
                background: isCurrent ? 'rgba(255,107,0,0.18)' : 'rgba(255,255,255,0.04)',
                border: isCurrent ? '1px solid var(--spotify-green)' : '1px solid rgba(255,255,255,0.08)',
                color: 'var(--text-main)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <img src={track.coverUrl} alt="" style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover' }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{track.title}</div>
                <div style={{ fontSize: 12, opacity: 0.72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{track.artist}</div>
              </div>
              <Play size={16} color="var(--spotify-green)" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
