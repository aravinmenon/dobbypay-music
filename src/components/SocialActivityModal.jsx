import React, { useEffect, useState } from 'react';
import {
  Users,
  X,
  Play,
  ListPlus,
  Heart,
  MessageCircle,
  Flag,
  UserPlus,
  Check,
  UserMinus,
  ShieldBan,
  Trash2,
  Send,
  Lock,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { apiFetch, getApiBase, resolveApiUrl } from '../services/authService';
import { formatLocaleDate } from '../i18n';

export default function SocialActivityModal() {
  const {
    showSocialModal,
    setShowSocialModal,
    currentUser,
    currentTrack,
    playTrack,
    addToQueue,
    triggerToast,
    isAdminRole,
    isSuperAdminRole,
    uiLocale,
  } = usePlayer();

  const [tab, setTab] = useState('activity');
  const [friends, setFriends] = useState([]);
  const [requests, setRequests] = useState([]);
  const [privacy, setPrivacy] = useState('friends');
  const [friendActivity, setFriendActivity] = useState([]);
  const [feed, setFeed] = useState([]);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [commentText, setCommentText] = useState({});
  const [privateSession, setPrivateSession] = useState(
    () => localStorage.getItem('sona_private_listening') === 'true'
  );

  const userId = currentUser?.id || currentUser?.email || '';

  const loadOverview = async () => {
    try {
      const res = await apiFetch(`social/overview?userId=${encodeURIComponent(userId)}`);
      if (res?.success) {
        setFriends(res.friends || []);
        setRequests(res.requests || []);
        setPrivacy(res.privacy || 'friends');
        setFriendActivity(res.friendActivity || []);
        setFeed(res.feed || []);
      }
    } catch (_) {}
  };

  useEffect(() => {
    if (!showSocialModal) return;
    loadOverview();

    let es = null;
    try {
      es = new EventSource(resolveApiUrl(getApiBase(), 'social/stream'));
      es.addEventListener('activity', () => loadOverview());
      es.addEventListener('feed', () => loadOverview());
      es.addEventListener('update', () => loadOverview());
    } catch (_) {}

    const poll = setInterval(loadOverview, 15000);
    const onEsc = (e) => {
      if (e.key === 'Escape') setShowSocialModal(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => {
      if (es) es.close();
      clearInterval(poll);
      window.removeEventListener('keydown', onEsc);
    };
  }, [showSocialModal, userId]);

  if (!showSocialModal) return null;

  const handleSearchUsers = async (e) => {
    e.preventDefault();
    if (!searchQ.trim()) return;
    try {
      const res = await apiFetch(`social/users/search?q=${encodeURIComponent(searchQ.trim())}`);
      if (res?.success) setSearchResults(res.users || []);
    } catch {
      triggerToast('User search failed');
    }
  };

  const handleSendRequest = async (toUser) => {
    if (!userId) return triggerToast('Sign in to add friends');
    const res = await apiFetch('social/friends/request', {
      method: 'POST',
      body: JSON.stringify({ fromUser: currentUser, toUser }),
    });
    if (res?.success) {
      triggerToast(`Friend request sent to ${toUser.name || toUser.username}`);
    } else {
      triggerToast(res?.message || 'Could not send request');
    }
  };

  const handleRespond = async (fromUserId, accept) => {
    const res = await apiFetch('social/friends/respond', {
      method: 'POST',
      body: JSON.stringify({ userId, userName: currentUser?.name, fromUserId, accept }),
    });
    if (res?.success) loadOverview();
  };

  const handleRemoveFriend = async (targetUserId, block = false) => {
    const res = await apiFetch('social/friends/remove', {
      method: 'POST',
      body: JSON.stringify({ userId, targetUserId, block }),
    });
    if (res?.success) {
      triggerToast(block ? 'User blocked' : 'Friend removed');
      loadOverview();
    }
  };

  const handlePrivacyChange = async (nextPrivacy) => {
    setPrivacy(nextPrivacy);
    if (!userId) return;
    await apiFetch('social/privacy', {
      method: 'POST',
      body: JSON.stringify({ userId, privacy: nextPrivacy }),
    }).catch(() => {});
  };

  const togglePrivateSession = () => {
    const next = !privateSession;
    setPrivateSession(next);
    try {
      localStorage.setItem('sona_private_listening', String(next));
    } catch (_) {}
    triggerToast(next ? 'Private session ON (activity hidden)' : 'Private session OFF');
  };

  const handlePostCurrent = async () => {
    if (!userId || !currentTrack) return triggerToast('Play a song and sign in to share');
    const res = await apiFetch('social/feed', {
      method: 'POST',
      body: JSON.stringify({
        user: currentUser,
        type: 'share',
        title: `Listening to ${currentTrack.title}`,
        track: currentTrack,
      }),
    });
    if (res?.success) {
      triggerToast('Shared to activity feed');
      loadOverview();
    }
  };

  const handleLikeFeed = async (id) => {
    if (!userId) return triggerToast('Sign in to like');
    await apiFetch(`social/feed/${encodeURIComponent(id)}/like`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
    loadOverview();
  };

  const handleComment = async (id) => {
    const text = (commentText[id] || '').trim();
    if (!text || !userId) return;
    const res = await apiFetch(`social/feed/${encodeURIComponent(id)}/comment`, {
      method: 'POST',
      body: JSON.stringify({ user: currentUser, text }),
    });
    if (res?.success) {
      setCommentText((p) => ({ ...p, [id]: '' }));
      loadOverview();
    } else {
      triggerToast(res?.message || 'Comment failed');
    }
  };

  const handleReport = async (itemId, commentId = null) => {
    await apiFetch('social/report', {
      method: 'POST',
      body: JSON.stringify({ itemId, commentId, reason: 'Inappropriate content' }),
    });
    triggerToast('Reported to moderators');
  };

  const handleModerateDelete = async (itemId, commentId) => {
    const res = await apiFetch('admin/social/moderate', {
      method: 'POST',
      body: JSON.stringify({ itemId, commentId }),
    });
    if (res?.success) {
      triggerToast('Comment removed');
      loadOverview();
    }
  };

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Social Feed and Friend Activity"
      onClick={() => setShowSocialModal(false)}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.68)',
        backdropFilter: 'blur(8px)',
        zIndex: 1200,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        className="glass-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 680,
          maxHeight: '86vh',
          overflowY: 'auto',
          borderRadius: 18,
          padding: 20,
          background: 'var(--bg-elevated, #14141c)',
          color: 'var(--text-primary, #fff)',
          border: '1px solid rgba(255,255,255,0.12)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Users size={20} color="#38bdf8" />
            <h2 style={{ margin: 0, fontSize: 18 }}>Friend Activity & Social Feed</h2>
          </div>
          <button
            type="button"
            aria-label="Close Social modal"
            onClick={() => setShowSocialModal(false)}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 6 }}
          >
            <X size={20} />
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className={`sp-chip ${tab === 'activity' ? 'active' : ''}`} onClick={() => setTab('activity')}>
              Friend Activity
            </button>
            <button type="button" className={`sp-chip ${tab === 'feed' ? 'active' : ''}`} onClick={() => setTab('feed')}>
              Feed
            </button>
            <button type="button" className={`sp-chip ${tab === 'friends' ? 'active' : ''}`} onClick={() => setTab('friends')}>
              Friends ({friends.length})
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select
              aria-label="Activity sharing privacy"
              value={privacy}
              onChange={(e) => handlePrivacyChange(e.target.value)}
              style={{ padding: '5px 8px', borderRadius: 8, background: 'rgba(255,255,255,0.08)', color: 'inherit', fontSize: 12 }}
            >
              <option value="everyone" style={{ color: '#000' }}>Share: Everyone</option>
              <option value="friends" style={{ color: '#000' }}>Share: Friends</option>
              <option value="nobody" style={{ color: '#000' }}>Share: Nobody</option>
            </select>
            <button
              type="button"
              className={`sp-chip ${privateSession ? 'active' : ''}`}
              aria-pressed={privateSession}
              onClick={togglePrivateSession}
              style={{ fontSize: 12 }}
            >
              <Lock size={12} /> {privateSession ? 'Private ON' : 'Private'}
            </button>
          </div>
        </div>

        {tab === 'activity' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {friendActivity.length === 0 ? (
              <div style={{ padding: 20, opacity: 0.72, textAlign: 'center' }}>
                No recent friend listening activity yet.
              </div>
            ) : (
              friendActivity.map((act, idx) => (
                <div
                  key={`${act.userId}-${idx}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.04)',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, opacity: 0.75 }}>{act.userName}</div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{act.track?.title}</div>
                    <div style={{ fontSize: 12, opacity: 0.72 }}>{act.track?.artist}</div>
                  </div>
                  <button
                    type="button"
                    className="sp-chip active"
                    aria-label={`Play ${act.track?.title}`}
                    onClick={() => act.track && playTrack(act.track)}
                  >
                    <Play size={14} /> Play
                  </button>
                  <button
                    type="button"
                    className="sp-chip"
                    aria-label={`Add ${act.track?.title} to queue`}
                    onClick={() => {
                      if (!act.track) return;
                      if (typeof addToQueue === 'function') addToQueue(act.track);
                      else playTrack(act.track);
                    }}
                  >
                    <ListPlus size={14} /> Queue
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'feed' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {currentTrack && (
              <button type="button" className="sp-chip active" onClick={handlePostCurrent} style={{ alignSelf: 'flex-start' }}>
                <Send size={14} /> Share "{currentTrack.title}" to Feed
              </button>
            )}
            {feed.length === 0 ? (
              <div style={{ padding: 20, opacity: 0.72, textAlign: 'center' }}>No activity posts yet.</div>
            ) : (
              feed.map((item) => (
                <div key={item.id} style={{ padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.04)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{item.userName}</strong>
                    <span style={{ fontSize: 11, opacity: 0.65 }}>{formatLocaleDate(item.createdAt, uiLocale)}</span>
                  </div>
                  <div style={{ margin: '6px 0', fontSize: 14 }}>{item.title}</div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                    <button type="button" className="sp-chip" onClick={() => handleLikeFeed(item.id)}>
                      <Heart size={13} /> {(item.likes || []).length}
                    </button>
                    {item.track && (
                      <button type="button" className="sp-chip" onClick={() => playTrack(item.track)}>
                        <Play size={13} /> Listen
                      </button>
                    )}
                    <button type="button" className="sp-chip" aria-label="Report post" onClick={() => handleReport(item.id)}>
                      <Flag size={13} /> Report
                    </button>
                  </div>

                  {(item.comments || []).map((c) => (
                    <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '4px 8px', background: 'rgba(255,255,255,0.03)', borderRadius: 6, marginBottom: 4 }}>
                      <span><strong>{c.userName}:</strong> {c.text}</span>
                      {(isAdminRole || isSuperAdminRole) && (
                        <button
                          type="button"
                          aria-label="Delete comment"
                          onClick={() => handleModerateDelete(item.id, c.id)}
                          style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  ))}

                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    <input
                      type="text"
                      aria-label="Write a comment"
                      placeholder="Add a comment..."
                      value={commentText[item.id] || ''}
                      onChange={(e) => setCommentText((p) => ({ ...p, [item.id]: e.target.value }))}
                      style={{ flex: 1, padding: '6px 8px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', color: 'inherit', border: 'none' }}
                    />
                    <button type="button" className="sp-chip" onClick={() => handleComment(item.id)}>
                      <MessageCircle size={13} /> Post
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'friends' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <form onSubmit={handleSearchUsers} style={{ display: 'flex', gap: 8 }}>
              <input
                type="search"
                aria-label="Search users by name or username"
                placeholder="Search username..."
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                style={{ flex: 1, padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.08)', color: 'inherit', border: 'none' }}
              />
              <button type="submit" className="sp-chip active">Search</button>
            </form>

            {searchResults.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <strong style={{ fontSize: 13 }}>Results</strong>
                {searchResults.map((u) => (
                  <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 8, borderRadius: 8, background: 'rgba(255,255,255,0.04)' }}>
                    <span>{u.name} (@{u.username})</span>
                    <button type="button" className="sp-chip" onClick={() => handleSendRequest(u)}>
                      <UserPlus size={13} /> Add
                    </button>
                  </div>
                ))}
              </div>
            )}

            {requests.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <strong style={{ fontSize: 13 }}>Pending Requests</strong>
                {requests.map((r) => (
                  <div key={r.fromUserId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 8, borderRadius: 8, background: 'rgba(255,255,255,0.04)' }}>
                    <span>{r.fromName}</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="sp-chip active" onClick={() => handleRespond(r.fromUserId, true)}>
                        <Check size={13} /> Accept
                      </button>
                      <button type="button" className="sp-chip" onClick={() => handleRespond(r.fromUserId, false)}>
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong style={{ fontSize: 13 }}>Your Friends</strong>
              {friends.length === 0 ? (
                <div style={{ fontSize: 12, opacity: 0.7 }}>No friends added yet.</div>
              ) : (
                friends.map((f) => (
                  <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 8, borderRadius: 8, background: 'rgba(255,255,255,0.04)' }}>
                    <span>{f.name}</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="sp-chip" onClick={() => handleRemoveFriend(f.id, false)}>
                        <UserMinus size={13} /> Remove
                      </button>
                      <button type="button" className="sp-chip" onClick={() => handleRemoveFriend(f.id, true)}>
                        <ShieldBan size={13} /> Block
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
