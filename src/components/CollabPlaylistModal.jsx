import React, { useEffect, useRef, useState } from 'react';
import {
  X, Users, Plus, Trash2, ArrowUp, ArrowDown, Share2, Copy, Check, ShieldOff, Play, Clock
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { apiFetch, getApiBase } from '../services/authService';
import { shareTrackOrPlaylist } from '../services/shareCard';

export default function CollabPlaylistModal() {
  const {
    showCollabPlaylist,
    setShowCollabPlaylist,
    currentUser,
    currentTrack,
    playTrack,
    triggerToast,
  } = usePlayer();

  const [playlist, setPlaylist] = useState(null);
  const [newTitle, setNewTitle] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinRole, setJoinRole] = useState('editor');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const esRef = useRef(null);

  const subscribe = (code) => {
    if (esRef.current) {
      try { esRef.current.close(); } catch {}
    }
    const base = getApiBase().replace(/\/+$/, '');
    const url = base.endsWith('.php')
      ? `/api/collab/${encodeURIComponent(code)}/stream`
      : `${base}/collab/${encodeURIComponent(code)}/stream`;
    const es = new EventSource(url);
    es.addEventListener('update', (ev) => {
      try { setPlaylist(JSON.parse(ev.data)); } catch {}
    });
    esRef.current = es;
  };

  useEffect(() => {
    return () => {
      if (esRef.current) {
        try { esRef.current.close(); } catch {}
      }
    };
  }, []);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('collab');
      const role = params.get('role') === 'viewer' ? 'viewer' : 'editor';
      if (code && !playlist) {
        joinByCode(code, role);
      }
    } catch (_) {}
  }, []);

  if (!showCollabPlaylist) return null;

  const myId = String(currentUser?.id || currentUser?.userId || '');
  const myMember = playlist?.members?.find((m) => String(m.userId) === myId);
  const isOwner = playlist && myId && String(playlist.ownerId) === myId;
  const canEdit = isOwner || myMember?.role === 'editor';

  const handleCreate = async () => {
    setBusy(true);
    try {
      const res = await apiFetch('collab/create', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim() || 'Our Collab Mix',
          user: currentUser,
          tracks: currentTrack ? [currentTrack] : [],
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.playlist) throw new Error(data.error || 'Failed to create playlist');
      setPlaylist(data.playlist);
      subscribe(data.playlist.code);
      setNewTitle('');
      triggerToast(`🎵 Collab Playlist created: ${data.playlist.code}`);
    } catch (err) {
      triggerToast(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const joinByCode = async (code, role = joinRole) => {
    setBusy(true);
    try {
      const clean = String(code || '').trim().toUpperCase();
      const res = await apiFetch(`collab/${encodeURIComponent(clean)}/join`, {
        method: 'POST',
        body: JSON.stringify({ user: currentUser, role }),
      });
      const data = await res.json();
      if (!res.ok || !data.playlist) throw new Error(data.error || 'Playlist not found');
      setPlaylist(data.playlist);
      subscribe(clean);
      setJoinCode('');
    } catch (err) {
      triggerToast(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const mutateTrack = async (payload) => {
    if (!playlist?.code) return;
    try {
      const res = await apiFetch(`collab/${encodeURIComponent(playlist.code)}/tracks`, {
        method: 'POST',
        body: JSON.stringify({ user: currentUser, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed');
      if (data.playlist) setPlaylist(data.playlist);
    } catch (err) {
      triggerToast(`❌ ${err.message}`);
    }
  };

  const handleRevoke = async (targetUserId) => {
    try {
      const res = await apiFetch(`collab/${encodeURIComponent(playlist.code)}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ user: currentUser, targetUserId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to revoke access');
      if (data.playlist) setPlaylist(data.playlist);
      triggerToast('Access revoked');
    } catch (err) {
      triggerToast(`❌ ${err.message}`);
    }
  };

  const copyInvite = async (role) => {
    if (!playlist?.code) return;
    const url = `${window.location.origin}${window.location.pathname}?collab=${playlist.code}&role=${role}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      triggerToast(`🔗 ${role.toUpperCase()} invite link copied`);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const handleShareCard = async () => {
    if (!playlist) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?collab=${playlist.code}&role=viewer`;
    await shareTrackOrPlaylist({
      title: playlist.title,
      subtitle: `${playlist.tracks.length} songs · Shared Playlist`,
      nowPlaying: currentTrack?.title || '',
      coverUrl: currentTrack?.coverUrl || playlist.tracks[0]?.coverUrl || '',
      shareUrl,
    });
    triggerToast('🖼️ Share card ready!');
  };

  return (
    <div className="modal-backdrop" onClick={() => setShowCollabPlaylist(false)}>
      <div
        className="theme-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Collaborative Playlists & Share Cards"
        style={{ maxWidth: 600 }}
      >
        <div className="theme-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="theme-header-icon-box">
              <Users size={22} color="var(--spotify-green)" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>
                Collaborative Playlists
              </h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                Live co-editing, Viewer/Editor roles &amp; Share Cards
              </p>
            </div>
          </div>
          <button type="button" className="theme-modal-close-btn" onClick={() => setShowCollabPlaylist(false)}>
            <X size={20} />
          </button>
        </div>

        <div className="theme-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {!playlist ? (
            <>
              <div className="theme-section">
                <h3 style={{ fontSize: '0.92rem', fontWeight: 700, margin: '0 0 8px' }}>Create Collaborative Playlist</h3>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Playlist title (e.g. Weekend Roadtrip)"
                    style={{ flex: 1, padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.16)', background: 'rgba(255,255,255,0.06)', color: '#fff', fontFamily: 'inherit' }}
                  />
                  <button type="button" className="sp-chip active" disabled={busy} onClick={handleCreate}>
                    Create
                  </button>
                </div>
              </div>

              <div className="theme-section" style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 14 }}>
                <h3 style={{ fontSize: '0.92rem', fontWeight: 700, margin: '0 0 8px' }}>Join Existing Playlist</h3>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="6-char code"
                    style={{ flex: 1, minWidth: 130, padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.16)', background: 'rgba(255,255,255,0.06)', color: '#fff', fontWeight: 800, letterSpacing: '0.12em', fontFamily: 'inherit' }}
                  />
                  <select
                    value={joinRole}
                    onChange={(e) => setJoinRole(e.target.value)}
                    style={{ padding: '10px', borderRadius: 10, background: 'rgba(255,255,255,0.08)', color: '#fff', border: '1px solid rgba(255,255,255,0.16)' }}
                  >
                    <option value="editor" style={{ background: '#18181c' }}>Editor</option>
                    <option value="viewer" style={{ background: '#18181c' }}>Viewer</option>
                  </select>
                  <button type="button" className="sp-chip active" disabled={busy || joinCode.length < 4} onClick={() => joinByCode(joinCode)}>
                    Join
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '10px 14px', borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}>
                <div>
                  <strong style={{ fontSize: '1rem' }}>{playlist.title}</strong>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Code: {playlist.code} · {playlist.tracks.length} songs</div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="sp-chip" onClick={() => copyInvite('editor')}>
                    {copied ? <Check size={12} /> : <Copy size={12} />} Invite Editor
                  </button>
                  <button type="button" className="sp-chip" onClick={() => copyInvite('viewer')}>
                    Invite Viewer
                  </button>
                  <button type="button" className="sp-chip active" onClick={handleShareCard}>
                    <Share2 size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} /> Share Card
                  </button>
                </div>
              </div>

              {canEdit && currentTrack && (
                <button
                  type="button"
                  className="sp-chip active"
                  onClick={() => mutateTrack({ action: 'add', track: currentTrack })}
                >
                  <Plus size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                  Add Currently Playing ({currentTrack.title})
                </button>
              )}

              {/* Tracks */}
              <div style={{ maxHeight: 200, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {playlist.tracks.map((t, idx) => (
                  <div key={`${t.id || t.title}-${idx}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '7px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                    <div style={{ minWidth: 0, cursor: 'pointer' }} onClick={() => playTrack(t, playlist.tracks)}>
                      <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{t.title}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Added by {t.addedBy || 'Member'}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button type="button" className="sp-chip" style={{ padding: '4px 7px' }} onClick={() => playTrack(t, playlist.tracks)} title="Play">
                        <Play size={12} />
                      </button>
                      {canEdit && idx > 0 && (
                        <button type="button" className="sp-chip" style={{ padding: '4px 7px' }} onClick={() => mutateTrack({ action: 'reorder', fromIndex: idx, toIndex: idx - 1 })}>
                          <ArrowUp size={12} />
                        </button>
                      )}
                      {canEdit && idx < playlist.tracks.length - 1 && (
                        <button type="button" className="sp-chip" style={{ padding: '4px 7px' }} onClick={() => mutateTrack({ action: 'reorder', fromIndex: idx, toIndex: idx + 1 })}>
                          <ArrowDown size={12} />
                        </button>
                      )}
                      {canEdit && (
                        <button type="button" className="sp-chip" style={{ padding: '4px 7px', color: '#f87171' }} onClick={() => mutateTrack({ action: 'remove', index: idx })}>
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Members & Owner Revoke */}
              <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 10 }}>
                <strong style={{ fontSize: '0.8rem' }}>Members ({playlist.members.length})</strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                  {playlist.members.map((m) => (
                    <span key={m.userId} className="sp-chip" style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      {m.name} ({m.role})
                      {isOwner && m.role !== 'owner' && (
                        <ShieldOff size={12} color="#f87171" style={{ cursor: 'pointer' }} onClick={() => handleRevoke(m.userId)} title="Revoke access" />
                      )}
                    </span>
                  ))}
                </div>
              </div>

              {/* Activity History */}
              <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 10 }}>
                <strong style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Clock size={13} /> Activity History
                </strong>
                <div style={{ maxHeight: 90, overflowY: 'auto', marginTop: 6, fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {(playlist.activity || []).map((a) => (
                    <div key={a.id}>
                      <strong style={{ color: '#fff' }}>{a.actor}</strong> {a.action}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
