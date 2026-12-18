/**
 * Collaborative Playlists with Viewer / Editor roles, track attribution,
 * activity history, owner revoke, and SSE live sync.
 */

const collabPlaylists = new Map();

function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return collabPlaylists.has(code) ? makeCode() : code;
}

function serialize(pl) {
  return {
    code: pl.code,
    title: pl.title,
    ownerId: pl.ownerId,
    ownerName: pl.ownerName,
    members: pl.members,
    tracks: pl.tracks,
    activity: pl.activity.slice(0, 30),
    createdAt: pl.createdAt,
  };
}

function broadcast(pl, eventName, payload) {
  const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of pl.clients) {
    try { res.write(msg); } catch { pl.clients.delete(res); }
  }
}

export function createCollabPlaylist({ title = 'Shared Playlist', user, tracks = [] }) {
  const code = makeCode();
  const ownerId = String(user?.userId || user?.id || `user_${Date.now()}`);
  const ownerName = user?.name || user?.email || 'Owner';
  const pl = {
    code,
    title: String(title || 'Shared Playlist').slice(0, 80),
    ownerId,
    ownerName,
    members: [{ userId: ownerId, name: ownerName, role: 'owner', joinedAt: new Date().toISOString() }],
    tracks: (Array.isArray(tracks) ? tracks : []).map((t) => ({
      ...t,
      addedBy: t.addedBy || ownerName,
      addedAt: new Date().toISOString(),
    })),
    activity: [{ id: `act_${Date.now()}`, actor: ownerName, action: 'created the collaborative playlist', at: new Date().toISOString() }],
    clients: new Set(),
    createdAt: new Date().toISOString(),
  };
  collabPlaylists.set(code, pl);
  return serialize(pl);
}

export function getCollabPlaylist(code) {
  const pl = collabPlaylists.get(String(code || '').trim().toUpperCase());
  return pl ? serialize(pl) : null;
}

export function joinCollabPlaylist(code, user, requestedRole = 'editor') {
  const pl = collabPlaylists.get(String(code || '').trim().toUpperCase());
  if (!pl) throw Object.assign(new Error('Collaborative playlist not found'), { status: 404 });
  const uid = String(user?.userId || user?.id || `guest_${Date.now()}`);
  const name = user?.name || user?.email || 'Collaborator';
  const existing = pl.members.find((m) => m.userId === uid);
  if (!existing) {
    const role = requestedRole === 'viewer' ? 'viewer' : 'editor';
    pl.members.push({ userId: uid, name, role, joinedAt: new Date().toISOString() });
    pl.activity.unshift({ id: `act_${Date.now()}`, actor: name, action: `joined as ${role}`, at: new Date().toISOString() });
    broadcast(pl, 'update', serialize(pl));
  }
  return serialize(pl);
}

export function subscribeCollab(code, res) {
  const pl = collabPlaylists.get(String(code || '').trim().toUpperCase());
  if (!pl) return null;
  pl.clients.add(res);
  res.write(`event: update\ndata: ${JSON.stringify(serialize(pl))}\n\n`);
  return () => pl.clients.delete(res);
}

function assertCanEdit(pl, user) {
  const uid = String(user?.userId || user?.id || '');
  const member = pl.members.find((m) => m.userId === uid);
  if (!member || member.role === 'viewer') {
    throw Object.assign(new Error('Only owners and editors can modify tracks'), { status: 403 });
  }
  return member;
}

export function addCollabTrack(code, user, track) {
  const pl = collabPlaylists.get(String(code || '').trim().toUpperCase());
  if (!pl) throw Object.assign(new Error('Playlist not found'), { status: 404 });
  const member = assertCanEdit(pl, user);
  const entry = { ...track, addedBy: member.name, addedAt: new Date().toISOString() };
  pl.tracks.push(entry);
  pl.activity.unshift({ id: `act_${Date.now()}`, actor: member.name, action: `added "${track.title}"`, at: new Date().toISOString() });
  const out = serialize(pl);
  broadcast(pl, 'update', out);
  return out;
}

export function removeCollabTrack(code, user, index) {
  const pl = collabPlaylists.get(String(code || '').trim().toUpperCase());
  if (!pl) throw Object.assign(new Error('Playlist not found'), { status: 404 });
  const member = assertCanEdit(pl, user);
  const removed = pl.tracks.splice(Number(index), 1)[0];
  if (removed) {
    pl.activity.unshift({ id: `act_${Date.now()}`, actor: member.name, action: `removed "${removed.title}"`, at: new Date().toISOString() });
  }
  const out = serialize(pl);
  broadcast(pl, 'update', out);
  return out;
}

export function reorderCollabTracks(code, user, fromIdx, toIdx) {
  const pl = collabPlaylists.get(String(code || '').trim().toUpperCase());
  if (!pl) throw Object.assign(new Error('Playlist not found'), { status: 404 });
  const member = assertCanEdit(pl, user);
  const f = Number(fromIdx);
  const t = Number(toIdx);
  if (f >= 0 && t >= 0 && f < pl.tracks.length && t < pl.tracks.length && f !== t) {
    const [item] = pl.tracks.splice(f, 1);
    pl.tracks.splice(t, 0, item);
    pl.activity.unshift({ id: `act_${Date.now()}`, actor: member.name, action: `reordered "${item.title}"`, at: new Date().toISOString() });
  }
  const out = serialize(pl);
  broadcast(pl, 'update', out);
  return out;
}

export function revokeCollabMember(code, user, targetUserId) {
  const pl = collabPlaylists.get(String(code || '').trim().toUpperCase());
  if (!pl) throw Object.assign(new Error('Playlist not found'), { status: 404 });
  const uid = String(user?.userId || user?.id || '');
  if (pl.ownerId !== uid) throw Object.assign(new Error('Only the playlist owner can revoke access'), { status: 403 });
  const target = pl.members.find((m) => m.userId === String(targetUserId));
  pl.members = pl.members.filter((m) => m.userId !== String(targetUserId) || m.role === 'owner');
  if (target) {
    pl.activity.unshift({ id: `act_${Date.now()}`, actor: pl.ownerName, action: `revoked access for ${target.name}`, at: new Date().toISOString() });
  }
  const out = serialize(pl);
  broadcast(pl, 'update', out);
  return out;
}
