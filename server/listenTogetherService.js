/**
 * Listen Together (Shared Sessions) in-memory room manager + SSE broadcaster.
 */

const sessions = new Map();

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return sessions.has(code) ? generateCode() : code;
}

function serializeSession(session) {
  return {
    code: session.code,
    hostId: session.hostId,
    hostName: session.hostName,
    allowAllControl: Boolean(session.allowAllControl),
    participants: session.participants.map((p) => ({
      userId: p.userId,
      name: p.name,
      avatarUrl: p.avatarUrl || '',
      joinedAt: p.joinedAt,
    })),
    playback: {
      track: session.playback.track || null,
      isPlaying: Boolean(session.playback.isPlaying),
      position: Number(session.playback.position) || 0,
      updatedAt: session.playback.updatedAt || Date.now(),
    },
    createdAt: session.createdAt,
  };
}

function broadcast(session, eventName, payload) {
  const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of session.clients) {
    try {
      res.write(msg);
    } catch {
      session.clients.delete(res);
    }
  }
}

export function createSession({ user, track = null, position = 0, isPlaying = false }) {
  const code = generateCode();
  const userId = String(user?.userId || user?.id || `guest_${Date.now()}`);
  const name = user?.name || user?.email || 'Host';
  const session = {
    code,
    hostId: userId,
    hostName: name,
    allowAllControl: false,
    participants: [
      {
        userId,
        name,
        avatarUrl: user?.avatarUrl || '',
        joinedAt: new Date().toISOString(),
      },
    ],
    playback: {
      track,
      isPlaying: Boolean(isPlaying),
      position: Number(position) || 0,
      updatedAt: Date.now(),
    },
    clients: new Set(),
    createdAt: new Date().toISOString(),
  };
  sessions.set(code, session);
  return serializeSession(session);
}

export function getSession(code) {
  const s = sessions.get(String(code || '').trim().toUpperCase());
  return s ? serializeSession(s) : null;
}

export function joinSession(code, user) {
  const clean = String(code || '').trim().toUpperCase();
  const session = sessions.get(clean);
  if (!session) {
    throw Object.assign(new Error('Session not found or ended'), { status: 404 });
  }
  const userId = String(user?.userId || user?.id || `guest_${Date.now()}`);
  const name = user?.name || user?.email || 'Listener';
  const exists = session.participants.some((p) => p.userId === userId);
  if (!exists) {
    session.participants.push({
      userId,
      name,
      avatarUrl: user?.avatarUrl || '',
      joinedAt: new Date().toISOString(),
    });
  }
  const serialized = serializeSession(session);
  broadcast(session, 'state', serialized);
  return serialized;
}

export function subscribeSession(code, res) {
  const clean = String(code || '').trim().toUpperCase();
  const session = sessions.get(clean);
  if (!session) return null;
  session.clients.add(res);
  res.write(`event: state\ndata: ${JSON.stringify(serializeSession(session))}\n\n`);
  return () => {
    session.clients.delete(res);
  };
}

export function syncSessionPlayback(code, user, { track, isPlaying, position }) {
  const clean = String(code || '').trim().toUpperCase();
  const session = sessions.get(clean);
  if (!session) {
    throw Object.assign(new Error('Session not found'), { status: 404 });
  }
  const userId = String(user?.userId || user?.id || '');
  if (!session.allowAllControl && session.hostId !== userId) {
    throw Object.assign(new Error('Only the host can control playback right now'), { status: 403 });
  }

  if (track !== undefined) session.playback.track = track;
  if (isPlaying !== undefined) session.playback.isPlaying = Boolean(isPlaying);
  if (position !== undefined) session.playback.position = Math.max(0, Number(position) || 0);
  session.playback.updatedAt = Date.now();

  const serialized = serializeSession(session);
  broadcast(session, 'sync', { ...serialized, actorId: userId });
  return serialized;
}

export function updateSessionSettings(code, user, { allowAllControl }) {
  const clean = String(code || '').trim().toUpperCase();
  const session = sessions.get(clean);
  if (!session) {
    throw Object.assign(new Error('Session not found'), { status: 404 });
  }
  const userId = String(user?.userId || user?.id || '');
  if (session.hostId !== userId) {
    throw Object.assign(new Error('Only the host can change session settings'), { status: 403 });
  }
  session.allowAllControl = Boolean(allowAllControl);
  const serialized = serializeSession(session);
  broadcast(session, 'state', serialized);
  return serialized;
}

export function leaveSession(code, user, { endAll = false } = {}) {
  const clean = String(code || '').trim().toUpperCase();
  const session = sessions.get(clean);
  if (!session) return { ended: true };

  const userId = String(user?.userId || user?.id || '');
  if (endAll && session.hostId === userId) {
    broadcast(session, 'ended', { code: clean, reason: 'Host ended the session' });
    for (const c of session.clients) {
      try { c.end(); } catch {}
    }
    sessions.delete(clean);
    return { ended: true };
  }

  session.participants = session.participants.filter((p) => p.userId !== userId);
  if (session.participants.length === 0) {
    sessions.delete(clean);
    return { ended: true };
  }

  // Host handover if host left
  if (session.hostId === userId) {
    const nextHost = session.participants[0];
    session.hostId = nextHost.userId;
    session.hostName = nextHost.name;
  }

  const serialized = serializeSession(session);
  broadcast(session, 'state', serialized);
  return { ended: false, session: serialized };
}
