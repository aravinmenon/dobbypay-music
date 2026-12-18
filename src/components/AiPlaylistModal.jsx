import React, { useState } from 'react';
import { X, Sparkles, RefreshCw, Trash2, Plus, Save, Play } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { CURATED_TRACKS } from '../data/indianMusicData';
import { apiFetch } from '../services/authService';
import { getSongCoverUrl } from '../services/phoneStorage';

const QUICK_MOODS = ['romantic', 'chill', 'happy', 'sad', 'workout'];
const QUICK_DECADES = ['1980s', '1990s', '2000s', '2010s', '2020s'];
const QUICK_LANGS = ['tamil', 'telugu', 'hindi', 'malayalam', 'kannada'];
const QUICK_LENGTHS = [10, 15, 25];

export default function AiPlaylistModal() {
  const {
    showAiPlaylist,
    setShowAiPlaylist,
    createPlaylistWithTracks,
    playTrack,
    currentUser,
    triggerToast,
  } = usePlayer();

  const [prompt, setPrompt] = useState('');
  const [chips, setChips] = useState({ mood: '', decade: '', language: '', length: 15 });
  const [loading, setLoading] = useState(false);
  const [generated, setGenerated] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  if (!showAiPlaylist) return null;

  const generate = async (appendMore = false) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch('ai/playlist', {
        method: 'POST',
        body: JSON.stringify({
          userId: currentUser?.id || currentUser?.userId || 'guest',
          prompt,
          chips,
          catalog: CURATED_TRACKS,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.error || 'Failed to generate AI playlist');
      }
      if (appendMore && generated?.tracks) {
        const existingTitles = new Set(generated.tracks.map((t) => String(t.title || '').toLowerCase()));
        const extra = (data.tracks || []).filter((t) => !existingTitles.has(String(t.title || '').toLowerCase())).slice(0, 5);
        setGenerated({ ...generated, tracks: [...generated.tracks, ...extra] });
      } else {
        setGenerated({ title: data.title, tracks: data.tracks || [], filters: data.filters });
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not reach AI playlist service');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveSong = (idx) => {
    if (!generated) return;
    setGenerated({
      ...generated,
      tracks: generated.tracks.filter((_, i) => i !== idx),
    });
  };

  const handleSave = () => {
    if (!generated?.tracks?.length) return;
    createPlaylistWithTracks(
      generated.title || 'AI Playlist',
      `Generated from: ${prompt || 'Mood & Decade chips'}`,
      generated.tracks[0]?.coverUrl || null,
      generated.tracks
    );
    apiFetch('analytics/event', {
      method: 'POST',
      body: JSON.stringify({ type: 'ai_playlist_create' }),
    }).catch(() => {});
    setShowAiPlaylist(false);
  };

  return (
    <div className="modal-backdrop" onClick={() => setShowAiPlaylist(false)}>
      <div
        className="theme-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Create with AI Playlist Generator"
        style={{ maxWidth: 580 }}
      >
        <div className="theme-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="theme-header-icon-box">
              <Sparkles size={22} color="var(--spotify-green)" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>Create with AI</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                Describe your vibe or pick quick chips
              </p>
            </div>
          </div>
          <button type="button" className="theme-modal-close-btn" onClick={() => setShowAiPlaylist(false)}>
            <X size={20} />
          </button>
        </div>

        <div className="theme-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. rainy evening drive, Tamil melodies from the 2000s"
              style={{
                flex: 1,
                padding: '11px 14px',
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.16)',
                background: 'rgba(255,255,255,0.06)',
                color: '#fff',
                fontFamily: 'inherit',
                fontSize: '0.88rem',
              }}
            />
            <button type="button" className="sp-chip active" disabled={loading} onClick={() => generate(false)}>
              <Sparkles size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />
              {loading ? 'Generating…' : 'Generate'}
            </button>
          </div>

          {/* Quick Chips */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', minWidth: 58 }}>Mood:</span>
              {QUICK_MOODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`sp-chip ${chips.mood === m ? 'active' : ''}`}
                  style={{ fontSize: '0.72rem', padding: '3px 9px' }}
                  onClick={() => setChips((c) => ({ ...c, mood: c.mood === m ? '' : m }))}
                >
                  {m}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', minWidth: 58 }}>Decade:</span>
              {QUICK_DECADES.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`sp-chip ${chips.decade === d ? 'active' : ''}`}
                  style={{ fontSize: '0.72rem', padding: '3px 9px' }}
                  onClick={() => setChips((c) => ({ ...c, decade: c.decade === d ? '' : d }))}
                >
                  {d}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', minWidth: 58 }}>Lang:</span>
              {QUICK_LANGS.map((l) => (
                <button
                  key={l}
                  type="button"
                  className={`sp-chip ${chips.language === l ? 'active' : ''}`}
                  style={{ fontSize: '0.72rem', padding: '3px 9px' }}
                  onClick={() => setChips((c) => ({ ...c, language: c.language === l ? '' : l }))}
                >
                  {l}
                </button>
              ))}
              {QUICK_LENGTHS.map((len) => (
                <button
                  key={len}
                  type="button"
                  className={`sp-chip ${chips.length === len ? 'active' : ''}`}
                  style={{ fontSize: '0.72rem', padding: '3px 9px' }}
                  onClick={() => setChips((c) => ({ ...c, length: len }))}
                >
                  {len} songs
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(239,68,68,0.16)', color: '#fca5a5', fontSize: '0.82rem' }}>
              {errorMsg}
            </div>
          )}

          {/* Loading Skeleton */}
          {loading && (
            <div className="sp-skeleton-list">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="sp-skeleton-row">
                  <div className="skeleton-shimmer sp-skeleton-thumb" />
                  <div className="sp-skeleton-lines">
                    <div className="skeleton-shimmer sp-skeleton-line-lg" />
                    <div className="skeleton-shimmer sp-skeleton-line-sm" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Empty State */}
          {!loading && !generated && !errorMsg && (
            <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
              Enter a prompt or select chips above, then click <strong>Generate</strong> to preview your AI playlist.
            </div>
          )}

          {/* Generated Preview */}
          {!loading && generated && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <strong style={{ fontSize: '0.95rem' }}>{generated.title} ({generated.tracks.length})</strong>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="sp-chip" onClick={() => generate(false)}>
                    <RefreshCw size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} /> Regenerate
                  </button>
                  <button type="button" className="sp-chip" onClick={() => generate(true)}>
                    <Plus size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} /> Add More
                  </button>
                  <button
                    type="button"
                    className="sp-chip active"
                    onClick={() => {
                      if (generated.tracks.length) {
                        playTrack(generated.tracks[0], generated.tracks);
                        triggerToast(`▶ Playing ${generated.title}`);
                      }
                    }}
                  >
                    <Play size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} /> Play
                  </button>
                  <button type="button" className="sp-chip active" onClick={handleSave}>
                    <Save size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} /> Save Playlist
                  </button>
                </div>
              </div>

              <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {generated.tracks.map((t, idx) => (
                  <div
                    key={`${t.id || t.title}-${idx}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '6px 10px',
                      borderRadius: 10,
                      background: 'rgba(255,255,255,0.04)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <img
                        src={getSongCoverUrl(t, 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=100')}
                        alt=""
                        style={{ width: 36, height: 36, borderRadius: 6, objectFit: 'cover' }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.84rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {t.title}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {t.artist}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveSong(idx)}
                      title="Remove Song"
                      style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', padding: 4 }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
