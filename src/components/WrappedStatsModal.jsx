import React, { useEffect, useState } from 'react';
import {
  X, ChevronLeft, ChevronRight, Share2, EyeOff, Sparkles, Clock, Flame, Music2
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { apiFetch } from '../services/authService';
import { shareTrackOrPlaylist } from '../services/shareCard';

const SLIDE_GRADIENTS = [
  'linear-gradient(135deg, #FF6B00 0%, #3b0764 100%)',
  'linear-gradient(135deg, #1DB954 0%, #0f172a 100%)',
  'linear-gradient(135deg, #7C3AED 0%, #1e1b4b 100%)',
  'linear-gradient(135deg, #EC4899 0%, #18181b 100%)',
];

export default function WrappedStatsModal() {
  const {
    showWrapped,
    setShowWrapped,
    currentUser,
    recentlyPlayedTracks,
    privateListening,
    setPrivateListening,
    triggerToast,
  } = usePlayer();

  const [period, setPeriod] = useState('year'); // 'week' | 'month' | 'year'
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    if (!showWrapped) return undefined;
    let cancelled = false;
    setLoading(true);
    apiFetch('wrapped', {
      method: 'POST',
      body: JSON.stringify({
        userId: currentUser?.id || currentUser?.userId || 'guest',
        period,
        history: (recentlyPlayedTracks || []).slice(0, 60),
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.stats) setStats(data.stats);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [showWrapped, period, currentUser?.id]);

  if (!showWrapped) return null;

  const totalSlides = 4;

  const handleShare = async () => {
    if (!stats) return;
    await shareTrackOrPlaylist({
      title: `My Sona Wrapped (${period.toUpperCase()})`,
      subtitle: `${stats.totalMinutes} mins · Top: ${stats.topArtists?.[0]?.name || 'Tamil Hits'}`,
      nowPlaying: stats.topSongs?.[0]?.title || '',
      coverUrl: stats.topSongs?.[0]?.coverUrl || '',
      accent: '#7C3AED',
    });
    apiFetch('analytics/event', {
      method: 'POST',
      body: JSON.stringify({ type: 'wrapped_share' }),
    }).catch(() => {});
    triggerToast('🎉 Wrapped card ready to share!');
  };

  return (
    <div className="modal-backdrop" onClick={() => setShowWrapped(false)}>
      <div
        className="theme-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Sona Wrapped & Personal Listening Stats"
        style={{
          maxWidth: 520,
          background: SLIDE_GRADIENTS[slideIdx % SLIDE_GRADIENTS.length],
          border: '1px solid rgba(255,255,255,0.2)',
        }}
      >
        {/* Story Progress Bars */}
        <div style={{ display: 'flex', gap: 6, padding: '14px 18px 0' }}>
          {Array.from({ length: totalSlides }).map((_, idx) => (
            <div
              key={idx}
              onClick={() => setSlideIdx(idx)}
              style={{
                flex: 1,
                height: 4,
                borderRadius: 999,
                background: idx <= slideIdx ? '#ffffff' : 'rgba(255,255,255,0.28)',
                cursor: 'pointer',
                transition: 'background 0.2s ease',
              }}
            />
          ))}
        </div>

        <div className="theme-modal-header" style={{ borderBottom: 'none' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sparkles size={20} color="#fff" />
            <h2 style={{ fontSize: '1.15rem', fontWeight: 900, margin: 0, color: '#fff' }}>
              Sona Wrapped · My Stats
            </h2>
          </div>
          <button type="button" className="theme-modal-close-btn" onClick={() => setShowWrapped(false)}>
            <X size={20} />
          </button>
        </div>

        {/* Period & Privacy Controls */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px 10px', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {['week', 'month', 'year'].map((p) => (
              <button
                key={p}
                type="button"
                className={`sp-chip ${period === p ? 'active' : ''}`}
                style={{ fontSize: '0.74rem', padding: '4px 10px', textTransform: 'capitalize' }}
                onClick={() => setPeriod(p)}
              >
                {p}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`sp-chip ${privateListening ? 'active' : ''}`}
            onClick={() => {
              setPrivateListening((p) => !p);
              triggerToast(!privateListening ? '🕵️ Private Listening ON (excluded from stats)' : 'Private Listening OFF');
            }}
            style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <EyeOff size={13} /> Private: {privateListening ? 'ON' : 'OFF'}
          </button>
        </div>

        {/* Story Card Body */}
        <div className="theme-modal-body" style={{ minHeight: 280, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          {loading || !stats ? (
            <div style={{ textAlign: 'center', color: '#fff', padding: 40 }}>Crunching your listening stats…</div>
          ) : slideIdx === 0 ? (
            <div style={{ textAlign: 'center', color: '#fff', padding: '12px 8px' }}>
              <Clock size={40} style={{ marginBottom: 10, opacity: 0.9 }} />
              <div style={{ fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.12em', opacity: 0.85 }}>
                Total Time Listened ({period})
              </div>
              <div style={{ fontSize: '3.2rem', fontWeight: 900, lineHeight: 1.1, margin: '8px 0' }}>
                {stats.totalMinutes} min
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 16, marginTop: 18, flexWrap: 'wrap' }}>
                <span className="sp-chip active"><Flame size={13} /> {stats.streakDays} day streak</span>
                <span className="sp-chip active">Peak hour: {stats.busiestHour}</span>
              </div>
            </div>
          ) : slideIdx === 1 ? (
            <div style={{ color: '#fff' }}>
              <h3 style={{ margin: '0 0 12px', fontSize: '1.1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Music2 size={18} /> Your Top Songs
              </h3>
              {(stats.topSongs || []).length === 0 ? (
                <p style={{ opacity: 0.8 }}>Play some songs to unlock your top tracks!</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {stats.topSongs.map((s, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 10, background: 'rgba(0,0,0,0.28)' }}>
                      <div>
                        <strong>#{i + 1} {s.title}</strong>
                        <div style={{ fontSize: '0.74rem', opacity: 0.8 }}>{s.artist}</div>
                      </div>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>{Math.round(s.seconds / 60)}m</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : slideIdx === 2 ? (
            <div style={{ color: '#fff' }}>
              <h3 style={{ margin: '0 0 12px', fontSize: '1.1rem', fontWeight: 800 }}>Top Artists &amp; Directors</h3>
              {(stats.topArtists || []).length === 0 ? (
                <p style={{ opacity: 0.8 }}>No artist stats yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {stats.topArtists.map((a, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 10, background: 'rgba(0,0,0,0.28)' }}>
                      <strong>#{i + 1} {a.name}</strong>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>{Math.round(a.seconds / 60)} min</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div style={{ textAlign: 'center', color: '#fff' }}>
              <div style={{ fontSize: '0.85rem', opacity: 0.85, marginBottom: 12 }}>YOUR SONIC IDENTITY</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                <div style={{ padding: 14, borderRadius: 14, background: 'rgba(0,0,0,0.3)' }}>
                  <div style={{ fontSize: '0.7rem', opacity: 0.75 }}>LANGUAGE</div>
                  <strong style={{ fontSize: '1.05rem' }}>{stats.topLanguage}</strong>
                </div>
                <div style={{ padding: 14, borderRadius: 14, background: 'rgba(0,0,0,0.3)' }}>
                  <div style={{ fontSize: '0.7rem', opacity: 0.75 }}>DECADE</div>
                  <strong style={{ fontSize: '1.05rem' }}>{stats.favoriteDecade}</strong>
                </div>
                <div style={{ padding: 14, borderRadius: 14, background: 'rgba(0,0,0,0.3)' }}>
                  <div style={{ fontSize: '0.7rem', opacity: 0.75 }}>MOOD</div>
                  <strong style={{ fontSize: '1.05rem' }}>{stats.topMood}</strong>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="theme-modal-footer" style={{ borderTop: '1px solid rgba(255,255,255,0.15)' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="sp-chip" disabled={slideIdx === 0} onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}>
              <ChevronLeft size={16} />
            </button>
            <button type="button" className="sp-chip" disabled={slideIdx === totalSlides - 1} onClick={() => setSlideIdx((i) => Math.min(totalSlides - 1, i + 1))}>
              <ChevronRight size={16} />
            </button>
          </div>
          <button type="button" className="sp-chip active" onClick={handleShare}>
            <Share2 size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} /> Share Wrapped Card
          </button>
        </div>
      </div>
    </div>
  );
}
