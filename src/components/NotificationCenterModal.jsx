import React, { useEffect, useState } from 'react';
import { X, Bell, CheckCheck, VolumeX, Volume2, Play } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { apiFetch } from '../services/authService';

export default function NotificationCenterModal() {
  const {
    showNotifications,
    setShowNotifications,
    currentUser,
    playTrack,
    triggerToast,
  } = usePlayer();

  const [notifications, setNotifications] = useState([]);
  const [muted, setMuted] = useState([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const uid = encodeURIComponent(currentUser?.id || currentUser?.userId || 'guest');
      const [nRes, fRes] = await Promise.all([
        apiFetch(`notifications?userId=${uid}`),
        apiFetch(`follow?userId=${uid}`),
      ]);
      const nData = await nRes.json().catch(() => ({}));
      const fData = await fRes.json().catch(() => ({}));
      setNotifications(Array.isArray(nData.notifications) ? nData.notifications : []);
      setMuted(Array.isArray(fData.muted) ? fData.muted : []);
    } catch (_) {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!showNotifications) return;
    load();
    // Request notification permission on web/Android WebView if available
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }, [showNotifications]);

  if (!showNotifications) return null;

  const markAllRead = async () => {
    try {
      const res = await apiFetch('notifications/read-all', {
        method: 'POST',
        body: JSON.stringify({ userId: currentUser?.id || 'guest' }),
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.notifications)) setNotifications(data.notifications);
      triggerToast('All notifications marked as read');
    } catch (_) {}
  };

  const toggleMute = async (artistName) => {
    try {
      const res = await apiFetch('follow/mute', {
        method: 'POST',
        body: JSON.stringify({ userId: currentUser?.id || 'guest', artistName }),
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.muted)) setMuted(data.muted);
      triggerToast(data.isMuted ? `🔇 Muted ${artistName}` : `🔔 Unmuted ${artistName}`);
    } catch (_) {}
  };

  return (
    <div className="modal-backdrop" onClick={() => setShowNotifications(false)}>
      <div
        className="theme-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="New Release Notifications"
        style={{ maxWidth: 500 }}
      >
        <div className="theme-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="theme-header-icon-box">
              <Bell size={22} color="var(--spotify-green)" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>Release Alerts</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                New tracks from artists &amp; directors you follow
              </p>
            </div>
          </div>
          <button type="button" className="theme-modal-close-btn" onClick={() => setShowNotifications(false)}>
            <X size={20} />
          </button>
        </div>

        <div className="theme-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="sp-chip" onClick={markAllRead}>
              <CheckCheck size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />
              Mark All Read
            </button>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28 }}>Loading notifications…</div>
          ) : notifications.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28, fontSize: '0.85rem' }}>
              No new release alerts yet. Follow your favorite artists, actors, or music directors to get notified!
            </div>
          ) : (
            <div style={{ maxHeight: 300, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {notifications.map((n) => {
                const isMuted = muted.includes(String(n.artistName || '').toLowerCase());
                return (
                  <div
                    key={n.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: n.read ? 'rgba(255,255,255,0.03)' : 'rgba(29,185,84,0.12)',
                      border: n.read ? '1px solid rgba(255,255,255,0.08)' : '1px solid rgba(29,185,84,0.35)',
                    }}
                  >
                    <div
                      style={{ minWidth: 0, cursor: n.track ? 'pointer' : 'default' }}
                      onClick={() => {
                        if (n.track) {
                          playTrack(n.track);
                          apiFetch('analytics/event', {
                            method: 'POST',
                            body: JSON.stringify({ type: 'notification_open' }),
                          }).catch(() => {});
                          setShowNotifications(false);
                        }
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{n.songTitle}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        New from {n.artistName}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {n.track && (
                        <button
                          type="button"
                          className="sp-chip active"
                          style={{ padding: '4px 8px' }}
                          onClick={() => {
                            playTrack(n.track);
                            apiFetch('analytics/event', {
                              method: 'POST',
                              body: JSON.stringify({ type: 'notification_open' }),
                            }).catch(() => {});
                            setShowNotifications(false);
                          }}
                        >
                          <Play size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="sp-chip"
                        style={{ padding: '4px 8px' }}
                        onClick={() => toggleMute(n.artistName)}
                        title={isMuted ? 'Unmute artist' : 'Mute artist'}
                      >
                        {isMuted ? <VolumeX size={13} color="#f87171" /> : <Volume2 size={13} />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
