import React, { useEffect, useState } from 'react';
import { X, Users, Copy, Check, LogOut, Crown, Radio } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';

export default function ListenTogetherModal() {
  const {
    showListenTogether,
    setShowListenTogether,
    listenSession,
    createListenTogetherSession,
    joinListenTogetherSession,
    toggleListenTogetherControl,
    leaveListenTogetherSession,
    currentUser,
    triggerToast,
  } = usePlayer();

  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  // Auto-join if ?session=CODE is in the URL
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('session');
      if (code && !listenSession) {
        joinListenTogetherSession(code).catch(() => {});
      }
    } catch (_) {}
  }, []);

  if (!showListenTogether) return null;

  const myId = String(currentUser?.id || currentUser?.userId || '');
  const isHost = listenSession && myId && String(listenSession.hostId) === myId;

  const handleCreate = async () => {
    setBusy(true);
    try {
      await createListenTogetherSession();
    } catch (err) {
      triggerToast(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await joinListenTogetherSession(joinCode);
      setJoinCode('');
    } catch (err) {
      triggerToast(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const copyShareLink = async () => {
    if (!listenSession?.code) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}?session=${listenSession.code}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      triggerToast(`🔗 Invite link copied (${listenSession.code})`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      triggerToast(`Session code: ${listenSession.code}`);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => setShowListenTogether(false)}>
      <div
        className="theme-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Listen Together Shared Session"
        style={{ maxWidth: 480 }}
      >
        <div className="theme-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="theme-header-icon-box">
              <Users size={22} color="var(--spotify-green)" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>
                Listen Together
              </h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                Real-time synced playback with friends
              </p>
            </div>
          </div>
          <button
            type="button"
            className="theme-modal-close-btn"
            onClick={() => setShowListenTogether(false)}
            aria-label="Close Listen Together"
          >
            <X size={20} />
          </button>
        </div>

        <div className="theme-modal-body">
          {!listenSession ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="theme-section">
                <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 8px' }}>
                  Start a Shared Session
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 12px' }}>
                  Create a 6-character session code and invite friends to listen in sync.
                </p>
                <button
                  type="button"
                  className="theme-save-btn"
                  disabled={busy}
                  onClick={handleCreate}
                  style={{ width: '100%', justifyContent: 'center', display: 'flex', alignItems: 'center', gap: 8 }}
                >
                  <Radio size={16} />
                  {busy ? 'Starting…' : 'Start Session'}
                </button>
              </div>

              <form onSubmit={handleJoin} className="theme-section" style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 16 }}>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 8px' }}>
                  Join with Code
                </h3>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="e.g. A7K9P2"
                    style={{
                      flex: 1,
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: '1px solid rgba(255,255,255,0.16)',
                      background: 'rgba(255,255,255,0.06)',
                      color: '#fff',
                      fontWeight: 800,
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      fontFamily: 'inherit',
                    }}
                  />
                  <button type="submit" className="sp-chip active" disabled={busy || joinCode.trim().length < 4}>
                    Join
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Code & Share */}
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 14,
                  background: 'rgba(29, 185, 84, 0.12)',
                  border: '1px solid rgba(29, 185, 84, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>SESSION CODE</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 900, letterSpacing: '0.18em', color: '#fff' }}>
                    {listenSession.code}
                  </div>
                </div>
                <button type="button" className="sp-chip active" onClick={copyShareLink}>
                  {copied ? <Check size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} /> : <Copy size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />}
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
              </div>

              {/* Control Permission Toggle */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>Everyone can control playback</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {listenSession.allowAllControl ? 'Any participant can play/pause/seek' : 'Only the host controls playback'}
                  </div>
                </div>
                <button
                  type="button"
                  className={`sp-chip ${listenSession.allowAllControl ? 'active' : ''}`}
                  disabled={!isHost}
                  onClick={() => toggleListenTogetherControl(!listenSession.allowAllControl)}
                >
                  {listenSession.allowAllControl ? 'ON' : 'OFF'}
                </button>
              </div>

              {/* Participants */}
              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 8 }}>
                  Participants ({listenSession.participants?.length || 0})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 170, overflowY: 'auto' }}>
                  {(listenSession.participants || []).map((p) => {
                    const pIsHost = String(p.userId) === String(listenSession.hostId);
                    const initial = (p.name || 'U').charAt(0).toUpperCase();
                    return (
                      <div
                        key={p.userId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          borderRadius: 10,
                          background: 'rgba(255,255,255,0.04)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div className="listen-dash-avatar" style={{ width: 30, height: 30, fontSize: '0.78rem' }}>
                            {initial}
                          </div>
                          <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{p.name}</span>
                        </div>
                        {pIsHost && (
                          <span className="sp-chip active" style={{ fontSize: '0.7rem', padding: '2px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Crown size={11} /> Host
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Leave / End Session */}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="sp-chip"
                  onClick={() => leaveListenTogetherSession({ endAll: false })}
                >
                  <LogOut size={13} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                  Leave Session
                </button>
                {isHost && (
                  <button
                    type="button"
                    className="sp-chip active"
                    style={{ background: '#ef4444', borderColor: '#ef4444' }}
                    onClick={() => leaveListenTogetherSession({ endAll: true })}
                  >
                    End for All
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
