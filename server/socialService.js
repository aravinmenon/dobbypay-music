/**
 * Social Feed & Friend Activity Service — Friends, Privacy, Activity Feed,
 * SSE real-time updates, rate limiting, block/report, and Admin comment moderation.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SOCIAL_PATH = path.join(__dirname, '..', 'data', 'social-state.json');

const sseClients = new Set();
const rateMap = new Map();

function readState() {
  try {
    if (!fs.existsSync(SOCIAL_PATH)) {
      return { friends: {}, requests: {}, blocked: {}, privacy: {}, nowPlaying: {}, feed: [], reports: [] };
    }
    const parsed = JSON.parse(fs.readFileSync(SOCIAL_PATH, 'utf8'));
    return {
      friends: parsed.friends || {},
      requests: parsed.requests || {},
      blocked: parsed.blocked || {},
      privacy: parsed.privacy || {},
      nowPlaying: parsed.nowPlaying || {},
      feed: Array.isArray(parsed.feed) ? parsed.feed : [],
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
    };
  } catch {
    return { friends: {}, requests: {}, blocked: {}, privacy: {}, nowPlaying: {}, feed: [], reports: [] };
  }
}

function writeState(state) {
  try {
    fs.mkdirSync(path.dirname(SOCIAL_PATH), { recursive: true });
    fs.writeFileSync(SOCIAL_PATH, `${JSON.stringify(state, null, 2)}\n`);
  } catch {}
}

function broadcastSocial(eventName, data) {
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); } catch { sseClients.delete(res); }
  }
}

export function checkSocialRateLimit(userId) {
  const key = String(userId || 'anon');
  const now = Date.now();
  const list = (rateMap.get(key) || []).filter((t) => now - t < 60 * 1000);
  if (list.length >= 30) return false;
  list.push(now);
  rateMap.set(key, list);
  return true;
}

export function subscribeSocialStream(res) {
  sseClients.add(res);
  return () => sseClients.delete(res);
}

export function getSocialOverview(userId) {
  const state = readState();
  const key = String(userId || 'guest');
  const myFriends = state.friends[key] || [];
  const friendIds = new Set(myFriends.map((f) => String(f.userId)));
  const blockedIds = new Set(state.blocked[key] || []);

  const friendActivity = Object.values(state.nowPlaying)
    .filter((entry) => {
      const uid = String(entry.userId);
      if (uid === key || blockedIds.has(uid)) return false;
      const priv = state.privacy[uid] || 'friends';
      if (priv === 'nobody') return false;
      if (priv === 'friends' && !friendIds.has(uid)) return false;
      return true;
    })
    .slice(0, 20);

  return {
    friends: myFriends,
    requests: state.requests[key] || [],
    privacy: state.privacy[key] || 'friends',
    friendActivity,
    feed: state.feed.filter((item) => !blockedIds.has(String(item.userId))).slice(0, 30),
    reports: state.reports,
  };
}

export function sendFriendRequest(fromUser, toUser) {
  const state = readState();
  const fromId = String(fromUser?.id || fromUser?.userId || 'guest');
  const toId = String(toUser?.id || toUser?.userId || '');
  if (!toId || fromId === toId) throw Object.assign(new Error('Invalid friend target'), { status: 400 });

  const reqs = state.requests[toId] || [];
  if (!reqs.some((r) => String(r.fromUserId) === fromId)) {
    reqs.unshift({
      id: `fr_${Date.now()}`,
      fromUserId: fromId,
      fromName: fromUser?.name || fromUser?.email || 'User',
      createdAt: new Date().toISOString(),
    });
    state.requests[toId] = reqs;
    writeState(state);
    broadcastSocial('update', { type: 'request' });
  }
  return { requests: reqs };
}

export function respondFriendRequest(userId, userName, fromUserId, accept = true) {
  const state = readState();
  const uid = String(userId || 'guest');
  const fid = String(fromUserId);
  const req = (state.requests[uid] || []).find((r) => String(r.fromUserId) === fid);
  state.requests[uid] = (state.requests[uid] || []).filter((r) => String(r.fromUserId) !== fid);

  let addedConnection = false;
  if (accept && req) {
    state.friends[uid] = state.friends[uid] || [];
    state.friends[fid] = state.friends[fid] || [];
    if (!state.friends[uid].some((f) => String(f.userId) === fid)) {
      state.friends[uid].push({ userId: fid, name: req.fromName });
      addedConnection = true;
    }
    if (!state.friends[fid].some((f) => String(f.userId) === uid)) {
      state.friends[fid].push({ userId: uid, name: userName || 'Friend' });
    }
  }
  writeState(state);
  broadcastSocial('update', { type: 'friend_response' });
  return { friends: state.friends[uid] || [], requests: state.requests[uid], addedConnection };
}

export function blockOrRemoveFriend(userId, targetId, block = false) {
  const state = readState();
  const uid = String(userId || 'guest');
  const tid = String(targetId);
  state.friends[uid] = (state.friends[uid] || []).filter((f) => String(f.userId) !== tid);
  if (block) {
    state.blocked[uid] = [...new Set([...(state.blocked[uid] || []), tid])];
  }
  writeState(state);
  return { friends: state.friends[uid] };
}

export function setSocialPrivacy(userId, level) {
  const state = readState();
  const clean = ['everyone', 'friends', 'nobody'].includes(level) ? level : 'friends';
  state.privacy[String(userId || 'guest')] = clean;
  writeState(state);
  return { privacy: clean };
}

export function updateSocialNowPlaying(user, track) {
  if (!track?.title) return;
  const state = readState();
  const uid = String(user?.id || user?.userId || 'guest');
  state.nowPlaying[uid] = {
    userId: uid,
    userName: user?.name || user?.email || 'Listener',
    track,
    updatedAt: new Date().toISOString(),
  };
  writeState(state);
  broadcastSocial('activity', state.nowPlaying[uid]);
}

export function postFeedActivity(user, { type = 'liked', title = '', track = null }) {
  const state = readState();
  const uid = String(user?.id || user?.userId || 'guest');
  const item = {
    id: `feed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId: uid,
    userName: user?.name || user?.email || 'Listener',
    type,
    title,
    track,
    likes: [],
    comments: [],
    createdAt: new Date().toISOString(),
  };
  state.feed = [item, ...state.feed].slice(0, 60);
  writeState(state);
  broadcastSocial('feed', item);
  return item;
}

export function likeFeedItem(userId, itemId) {
  const state = readState();
  const item = state.feed.find((f) => f.id === itemId);
  if (!item) return null;
  const uid = String(userId || 'guest');
  item.likes = item.likes.includes(uid) ? item.likes.filter((id) => id !== uid) : [...item.likes, uid];
  writeState(state);
  broadcastSocial('feed', item);
  return item;
}

export function commentFeedItem(user, itemId, text) {
  const state = readState();
  const item = state.feed.find((f) => f.id === itemId);
  if (!item) return null;
  const comment = {
    id: `cmt_${Date.now()}`,
    userId: String(user?.id || user?.userId || 'guest'),
    userName: user?.name || user?.email || 'Listener',
    text: String(text || '').trim().slice(0, 240),
    createdAt: new Date().toISOString(),
  };
  if (comment.text) {
    item.comments.push(comment);
    writeState(state);
    broadcastSocial('feed', item);
  }
  return item;
}

export function reportOrModerate({ action = 'report', itemId, commentId, reason = '', actor = 'User' }) {
  const state = readState();
  if (action === 'delete_comment') {
    const item = state.feed.find((f) => f.id === itemId);
    if (item) {
      item.comments = item.comments.filter((c) => c.id !== commentId);
    }
  } else {
    state.reports.unshift({
      id: `rep_${Date.now()}`,
      itemId,
      commentId: commentId || null,
      reason: String(reason || 'Inappropriate content').slice(0, 200),
      actor,
      createdAt: new Date().toISOString(),
    });
  }
  writeState(state);
  return { ok: true, reports: state.reports };
}
