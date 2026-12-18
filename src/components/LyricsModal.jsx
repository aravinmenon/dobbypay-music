import React, { useEffect, useRef, useState } from 'react';
import { usePlayer } from '../context/PlayerContext';
import { getSongCoverUrl } from '../services/phoneStorage';
import { resolveTrackLyrics, trackLyricsViewEvent } from '../services/lyricsService';
import { X, Mic2, Sparkles, Type } from 'lucide-react';

const FONT_SIZES = [
  { id: 'sm', label: 'S', px: 16 },
  { id: 'md', label: 'M', px: 20 },
  { id: 'lg', label: 'L', px: 24 },
  { id: 'xl', label: 'XL', px: 28 },
];

function KaraokeLine({ text, progress }) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (words.length <= 1) return <span>{text}</span>;
  const activeCount = Math.max(1, Math.ceil(words.length * Math.max(0, Math.min(1, progress))));
  return (
    <span>
      {words.map((w, idx) => (
        <span
          key={idx}
          style={{
            color: idx < activeCount ? 'var(--spotify-green, #1db954)' : 'rgba(255,255,255,0.55)',
            transition: 'color 0.15s ease',
            marginRight: 6,
            display: 'inline-block',
          }}
        >
          {w}
        </span>
      ))}
    </span>
  );
}

export default function LyricsModal() {
  const { showLyrics, setShowLyrics, currentTrack, currentTime, duration, seekTo } = usePlayer();
  const activeLyricRef = useRef(null);
  const [lyricsData, setLyricsData] = useState({ synced: false, lines: [], source: 'none' });
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [karaokeMode, setKaraokeMode] = useState(true);
  const [fontSizeId, setFontSizeId] = useState('md');

  useEffect(() => {
    if (showLyrics) {
      trackLyricsViewEvent();
    }
  }, [showLyrics, currentTrack?.id]);

  useEffect(() => {
    if (!showLyrics || !currentTrack) return;
    let cancelled = false;
    setLyricsLoading(true);
    resolveTrackLyrics(currentTrack)
      .then((res) => {
        if (!cancelled) setLyricsData(res);
      })
      .catch(() => {
        if (!cancelled) setLyricsData({ synced: false, lines: [], source: 'none' });
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [showLyrics, currentTrack?.id, currentTrack?.title, currentTrack?.saavnId]);

  const lyrics = lyricsData.lines || [];

  // Find index of current line
  let activeIndex = 0;
  for (let i = 0; i < lyrics.length; i++) {
    if (currentTime >= lyrics[i].time) {
      activeIndex = i;
    }
  }

  useEffect(() => {
    if (activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIndex, showLyrics]);

  if (!showLyrics || !currentTrack) return null;

  const fontPx = (FONT_SIZES.find((f) => f.id === fontSizeId) || FONT_SIZES[1]).px;
  const currentLineStart = lyrics[activeIndex]?.time || 0;
  const nextLineStart = lyrics[activeIndex + 1]?.time ?? (duration || currentLineStart + 5);
  const lineSpan = Math.max(0.5, nextLineStart - currentLineStart);
  const lineProgress = Math.max(0, Math.min(1, (currentTime - currentLineStart) / lineSpan));

  return (
    <div
      className="lyrics-drawer"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        width: '100%',
        maxWidth: '100%',
        background: `radial-gradient(circle at 50% 15%, ${currentTrack.color || '#4c1d95'}55 0%, #0b0b12 65%)`,
        backdropFilter: 'blur(22px)',
        padding: '20px clamp(16px, 4vw, 48px)',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Full-screen Lyrics & Karaoke"
    >
      {/* Top Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Mic2 size={22} color="var(--spotify-green, #1db954)" />
          <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>
            {karaokeMode ? 'Karaoke Lyrics' : 'Lyrics'}
          </h3>
          {lyricsData.source === 'offline-cache' && (
            <span className="sp-chip" style={{ fontSize: '0.7rem', padding: '2px 8px' }}>
              Offline Cached
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`sp-chip ${karaokeMode ? 'active' : ''}`}
            onClick={() => setKaraokeMode((p) => !p)}
            title="Toggle Karaoke Mode"
          >
            <Sparkles size={13} style={{ marginRight: 5, verticalAlign: 'middle' }} />
            Karaoke {karaokeMode ? 'ON' : 'OFF'}
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 999, padding: '2px 6px' }}>
            <Type size={13} color="#a1a1aa" />
            {FONT_SIZES.map((fs) => (
              <button
                key={fs.id}
                type="button"
                className={`sp-chip ${fontSizeId === fs.id ? 'active' : ''}`}
                onClick={() => setFontSizeId(fs.id)}
                style={{ padding: '3px 8px', fontSize: '0.72rem' }}
              >
                {fs.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="create-pl-btn"
            onClick={() => setShowLyrics(false)}
            aria-label="Close Lyrics"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Track Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 12, borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
        <img
          src={getSongCoverUrl(currentTrack, '')}
          alt={currentTrack.title}
          style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover' }}
        />
        <div>
          <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>{currentTrack.title}</div>
          <div style={{ fontSize: '0.8rem', color: '#a1a1aa' }}>{currentTrack.artist}</div>
        </div>
      </div>

      {/* Lyrics Body */}
      <div className="lyrics-scroll" style={{ flex: 1, overflowY: 'auto', padding: '18px 0', maxWidth: 820, width: '100%', margin: '0 auto' }}>
        {lyricsLoading ? (
          <div style={{ textAlign: 'center', color: '#a1a1aa', padding: 40, fontSize: '0.95rem' }}>
            Loading synced lyrics…
          </div>
        ) : lyrics.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#a1a1aa', padding: 48 }}>
            <Mic2 size={36} style={{ opacity: 0.45, marginBottom: 10 }} />
            <div style={{ fontWeight: 700, fontSize: '1rem', color: '#fff' }}>Lyrics unavailable</div>
            <p style={{ fontSize: '0.82rem', marginTop: 6 }}>
              No synced or plain-text lyrics were found for this track yet.
            </p>
          </div>
        ) : (
          lyrics.map((line, idx) => {
            const isActive = idx === activeIndex;
            const isPast = idx < activeIndex;
            return (
              <div
                key={idx}
                ref={isActive ? activeLyricRef : null}
                onClick={() => {
                  if (typeof line.time === 'number' && typeof seekTo === 'function') {
                    seekTo(line.time);
                  }
                }}
                title="Tap to jump to this timestamp"
                style={{
                  cursor: 'pointer',
                  padding: '10px 12px',
                  borderRadius: 10,
                  fontSize: isActive && karaokeMode ? `${fontPx + 6}px` : `${fontPx}px`,
                  fontWeight: isActive ? 800 : 600,
                  lineHeight: 1.45,
                  color: isActive ? '#ffffff' : isPast ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.58)',
                  opacity: karaokeMode && !isActive ? 0.45 : 1,
                  transform: isActive && karaokeMode ? 'scale(1.02)' : 'scale(1)',
                  transformOrigin: 'left center',
                  transition: 'all 0.22s ease',
                  background: isActive ? 'rgba(255,255,255,0.07)' : 'transparent',
                }}
              >
                {isActive && karaokeMode ? (
                  <KaraokeLine text={line.text} progress={lineProgress} />
                ) : (
                  line.text
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
