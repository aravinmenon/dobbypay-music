/**
 * Follow Artists / Actors / Directors + New Release Notifications + Per-Artist Mute.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STATE_PATH = path.join(__dirname, '..', 'data', 'follow-state.json');

function readState() {
  try {
    if (!fs.existsSync(STATE_PATH)) return { follows: {}, muted: {}, notifications: {}, seenSongIds: [] };
    const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
    return {
      follows: parsed.follows || {},
      muted: parsed.muted || {},
      notifications: parsed.notifications || {},
      seenSongIds: Array.isArray(parsed.seenSongIds) ? parsed.seenSongIds : [],
    };
  } catch {
    return { follows: {}, muted: {}, notifications: {}, seenSongIds: [] };
  }
}

function writeState(state) {
  try {
    fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
    fs.writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
  } catch {}
}

export function getUserFollows(userId) {
  const state = readState();
  const key = String(userId || 'guest');
  return {
    following: state.follows[key] || [],
    muted: state.muted[key] || [],
  };
}

export function toggleFollowArtist(userId, artist) {
  const state = readState();
  const key = String(userId || 'guest');
  const list = state.follows[key] || [];
  const name = String(artist?.name || artist || '').trim();
  if (!name) return { following: list, isFollowing: false };

  const exists = list.some((a) => a.name.toLowerCase() === name.toLowerCase());
  let next;
  if (exists) {
    next = list.filter((a) => a.name.toLowerCase() !== name.toLowerCase());
  } else {
    next = [
      {
        name,
        type: artist?.type || 'artist',
        coverUrl: artist?.coverUrl || '',
        followedAt: new Date().toISOString(),
      },
      ...list,
    ];
  }
  state.follows[key] = next;
  writeState(state);
  return { following: next, isFollowing: !exists };
}

export function toggleMuteArtist(userId, artistName) {
  const state = readState();
  const key = String(userId || 'guest');
  const list = state.muted[key] || [];
  const clean = String(artistName || '').trim().toLowerCase();
  const exists = list.includes(clean);
  state.muted[key] = exists ? list.filter((n) => n !== clean) : [...list, clean];
  writeState(state);
  return { muted: state.muted[key], isMuted: !exists };
}

export function getUserNotifications(userId) {
  const state = readState();
  const key = String(userId || 'guest');
  const list = state.notifications[key] || [];
  return {
    notifications: list,
    unreadCount: list.filter((n) => !n.read).length,
  };
}

export function markAllNotificationsRead(userId) {
  const state = readState();
  const key = String(userId || 'guest');
  state.notifications[key] = (state.notifications[key] || []).map((n) => ({ ...n, read: true }));
  writeState(state);
  return { notifications: state.notifications[key], unreadCount: 0 };
}

export function pushNewReleaseNotification(track) {
  if (!track?.title) return 0;
  const state = readState();
  const songKey = String(track.id || track.title);
  if (state.seenSongIds.includes(songKey)) return 0;
  state.seenSongIds = [songKey, ...state.seenSongIds].slice(0, 500);

  const artistBlob = `${track.artist || ''} ${track.director || ''}`.toLowerCase();
  let created = 0;

  for (const [uid, list] of Object.entries(state.follows)) {
    const mutedList = state.muted[uid] || [];
    const matched = (list || []).find((f) => {
      const fn = f.name.toLowerCase();
      return !mutedList.includes(fn) && artistBlob.includes(fn);
    });
    if (matched) {
      const cur = state.notifications[uid] || [];
      state.notifications[uid] = [
        {
          id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          artistName: matched.name,
          songTitle: track.title,
          track,
          read: false,
          createdAt: new Date().toISOString(),
        },
        ...cur,
      ].slice(0, 40);
      created += 1;
    }
  }
  writeState(state);
  return created;
}

export function startReleaseMonitorJob(pool) {
  const checkNewReleases = async () => {
    try {
      const [rows] = await pool.query(
        `SELECT id, title, artist, director_name AS director, album, duration, duration_sec AS durationSec, audio_url AS audioUrl, cover_url AS coverUrl FROM songs ORDER BY id DESC LIMIT 10`
      );
      for (const r of rows || []) {
        pushNewReleaseNotification(r);
      }
    } catch (_) {}
  };
  setTimeout(checkNewReleases, 10000);
  return setInterval(checkNewReleases, 5 * 60 * 1000);
}
