/**
 * Music Quiz & Daily Challenges — server-validated answers, rate limits, leaderboards.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import pool, { isDatabaseOnline } from './db.js';
import { incrementFeatureAnalytics } from './featureAnalyticsService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_PATH = path.join(__dirname, '..', 'data', 'quiz-state.json');

const DIFFICULTIES = {
  easy: { clipSec: 15, points: 10, timeLimitSec: 25 },
  medium: { clipSec: 10, points: 20, timeLimitSec: 18 },
  hard: { clipSec: 5, points: 35, timeLimitSec: 12 },
};

function readState() {
  try {
    if (!fs.existsSync(STATE_PATH)) {
      return { sessions: {}, scores: [], badges: {}, daily: null, friends: {} };
    }
    return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  } catch {
    return { sessions: {}, scores: [], badges: {}, daily: null, friends: {} };
  }
}

function writeState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
}

function dayKey(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function loadCatalogSongs({ language, decade, limit = 80 } = {}) {
  const fallback = [
    { id: 'demo1', title: 'Chilla Chilla', artist: 'Anirudh Ravichander', album: 'Thunivu', language_id: 'tamil', decade: '2020s', audio_url: '', cover_url: '', release_year: 2023 },
    { id: 'demo2', title: 'Why This Kolaveri Di', artist: 'Dhanush', album: '3', language_id: 'tamil', decade: '2010s', audio_url: '', cover_url: '', release_year: 2011 },
    { id: 'demo3', title: 'Kesariya', artist: 'Arijit Singh', album: 'Brahmastra', language_id: 'hindi', decade: '2020s', audio_url: '', cover_url: '', release_year: 2022 },
    { id: 'demo4', title: 'Naatu Naatu', artist: 'Rahul Sipligunj', album: 'RRR', language_id: 'telugu', decade: '2020s', audio_url: '', cover_url: '', release_year: 2021 },
    { id: 'demo5', title: 'Munbe Vaa', artist: 'Shankar Mahadevan', album: 'Sillunu Oru Kaadhal', language_id: 'tamil', decade: '2000s', audio_url: '', cover_url: '', release_year: 2006 },
    { id: 'demo6', title: 'Badtameez Dil', artist: 'Benny Dayal', album: 'Yeh Jawaani Hai Deewani', language_id: 'hindi', decade: '2010s', audio_url: '', cover_url: '', release_year: 2013 },
    { id: 'demo7', title: 'Rowdy Baby', artist: 'Dhanush', album: 'Maari 2', language_id: 'tamil', decade: '2010s', audio_url: '', cover_url: '', release_year: 2018 },
    { id: 'demo8', title: 'Tum Hi Ho', artist: 'Arijit Singh', album: 'Aashiqui 2', language_id: 'hindi', decade: '2010s', audio_url: '', cover_url: '', release_year: 2013 },
  ];

  if (!isDatabaseOnline() || !pool) return fallback;
  try {
    let sql = `SELECT id, title, artist, album, language_id, decade, audio_url, cover_url, release_year
               FROM songs WHERE audio_url IS NOT NULL AND audio_url != ''`;
    const params = [];
    if (language) {
      sql += ` AND language_id = ?`;
      params.push(language);
    }
    if (decade) {
      sql += ` AND decade = ?`;
      params.push(decade);
    }
    sql += ` ORDER BY RAND() LIMIT ?`;
    params.push(limit);
    const [rows] = await pool.query(sql, params);
    if (rows?.length >= 4) return rows;
  } catch (_) {}
  return fallback;
}

function buildQuestion(type, song, poolSongs, difficulty) {
  const conf = DIFFICULTIES[difficulty] || DIFFICULTIES.medium;
  const distractors = shuffle(poolSongs.filter((s) => s.id !== song.id)).slice(0, 3);
  let prompt = '';
  let options = [];
  let answer = '';

  if (type === 'guess_song') {
    prompt = `Guess the song (${conf.clipSec}s clip)`;
    options = shuffle([song, ...distractors]).map((s) => s.title);
    answer = song.title;
  } else if (type === 'finish_lyric') {
    prompt = `Finish the lyric vibe for "${song.title}" — which artist sings it?`;
    options = shuffle([song, ...distractors]).map((s) => s.artist);
    answer = song.artist;
  } else {
    prompt = 'Name the movie / album';
    options = shuffle([song, ...distractors]).map((s) => s.album || s.title);
    answer = song.album || song.title;
  }

  const id = crypto.randomBytes(8).toString('hex');
  return {
    id,
    type,
    prompt,
    options,
    clipSec: conf.clipSec,
    timeLimitSec: conf.timeLimitSec,
    points: conf.points,
    audioUrl: song.audio_url || null,
    coverUrl: song.cover_url || null,
    // server-only answer hash stored in session
    _answer: answer,
    _songId: song.id,
  };
}

export async function startQuizSession({
  userId,
  mode = 'guess_song',
  difficulty = 'medium',
  language,
  decade,
  daily = false,
  questionCount = 5,
}) {
  const songs = await loadCatalogSongs({ language, decade, limit: 60 });
  if (songs.length < 4) return { ok: false, error: 'Not enough catalog songs for a quiz' };

  const state = readState();
  let selected = shuffle(songs).slice(0, questionCount);

  if (daily) {
    const key = dayKey();
    if (!state.daily || state.daily.day !== key) {
      const seed = crypto.createHash('sha256').update(key).digest('hex');
      const seeded = [...songs].sort((a, b) => {
        const ha = crypto.createHash('md5').update(seed + a.id).digest('hex');
        const hb = crypto.createHash('md5').update(seed + b.id).digest('hex');
        return ha.localeCompare(hb);
      });
      state.daily = { day: key, songIds: seeded.slice(0, 5).map((s) => s.id) };
    }
    selected = state.daily.songIds
      .map((id) => songs.find((s) => s.id === id) || songs[0])
      .filter(Boolean)
      .slice(0, 5);
  }

  const types = mode === 'mixed'
    ? ['guess_song', 'finish_lyric', 'name_movie']
    : [mode === 'finish_lyric' ? 'finish_lyric' : mode === 'name_movie' ? 'name_movie' : 'guess_song'];

  const questions = selected.map((song, idx) => {
    const type = types[idx % types.length];
    return buildQuestion(type, song, songs, difficulty);
  });

  const sessionId = `quiz_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const session = {
    id: sessionId,
    userId: String(userId),
    difficulty,
    daily: !!daily,
    language: language || null,
    decade: decade || null,
    createdAt: Date.now(),
    score: 0,
    streak: 0,
    answered: {},
    questions: questions.map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      options: q.options,
      clipSec: q.clipSec,
      timeLimitSec: q.timeLimitSec,
      points: q.points,
      audioUrl: q.audioUrl,
      coverUrl: q.coverUrl,
      _answer: q._answer,
      startedAt: null,
    })),
  };
  state.sessions[sessionId] = session;
  writeState(state);
  incrementFeatureAnalytics('quiz_start');

  return {
    ok: true,
    session: {
      id: sessionId,
      difficulty,
      daily: !!daily,
      questions: session.questions.map(({ _answer, ...pub }) => pub),
    },
  };
}

export function startQuestionTimer(sessionId, questionId, userId) {
  const state = readState();
  const session = state.sessions[sessionId];
  if (!session || String(session.userId) !== String(userId)) {
    return { ok: false, error: 'Session not found' };
  }
  const q = session.questions.find((x) => x.id === questionId);
  if (!q) return { ok: false, error: 'Question not found' };
  q.startedAt = Date.now();
  writeState(state);
  return { ok: true, startedAt: q.startedAt, timeLimitSec: q.timeLimitSec };
}

export function submitAnswer({ sessionId, questionId, answer, userId }) {
  const state = readState();
  const session = state.sessions[sessionId];
  if (!session || String(session.userId) !== String(userId)) {
    return { ok: false, error: 'Session not found' };
  }
  const q = session.questions.find((x) => x.id === questionId);
  if (!q) return { ok: false, error: 'Question not found' };
  if (session.answered[questionId]) {
    return { ok: false, error: 'Already answered' };
  }
  const started = q.startedAt || session.createdAt;
  const elapsedMs = Date.now() - started;
  const limitMs = (q.timeLimitSec + 2) * 1000; // small network grace
  const timedOut = elapsedMs > limitMs;
  const correct = !timedOut && String(answer || '').trim() === String(q._answer || '').trim();
  let gained = 0;
  if (correct) {
    session.streak = (session.streak || 0) + 1;
    const streakBonus = Math.min(15, (session.streak - 1) * 3);
    gained = q.points + streakBonus;
    session.score += gained;
  } else {
    session.streak = 0;
  }
  session.answered[questionId] = {
    correct,
    timedOut,
    answer,
    gained,
    at: Date.now(),
  };
  writeState(state);
  return {
    ok: true,
    correct,
    timedOut,
    correctAnswer: q._answer,
    gained,
    score: session.score,
    streak: session.streak,
  };
}

export function finishSession({ sessionId, userId, displayName }) {
  const state = readState();
  const session = state.sessions[sessionId];
  if (!session || String(session.userId) !== String(userId)) {
    return { ok: false, error: 'Session not found' };
  }
  const entry = {
    userId: String(userId),
    name: String(displayName || 'Player').slice(0, 40),
    score: session.score,
    daily: !!session.daily,
    day: dayKey(),
    week: dayKey().slice(0, 7),
    at: new Date().toISOString(),
    sessionId,
  };
  state.scores.unshift(entry);
  state.scores = state.scores.slice(0, 2000);

  const badges = state.badges[String(userId)] || [];
  if (session.score >= 100 && !badges.includes('centurion')) badges.push('centurion');
  if (session.streak >= 5 && !badges.includes('on_fire')) badges.push('on_fire');
  if (session.daily && session.score >= 80 && !badges.includes('daily_hero')) badges.push('daily_hero');
  state.badges[String(userId)] = badges;

  delete state.sessions[sessionId];
  writeState(state);
  incrementFeatureAnalytics('quiz_complete');
  return {
    ok: true,
    score: entry.score,
    badges,
    shareCard: {
      title: 'Dobby Music Quiz',
      subtitle: session.daily ? 'Daily Challenge' : 'Music Quiz',
      score: entry.score,
      name: entry.name,
      day: entry.day,
    },
  };
}

export function getLeaderboard({ scope = 'daily', userId } = {}) {
  const state = readState();
  const today = dayKey();
  const week = today.slice(0, 7);
  let rows = state.scores || [];
  if (scope === 'daily') rows = rows.filter((r) => r.day === today);
  else if (scope === 'weekly') rows = rows.filter((r) => r.week === week);
  else if (scope === 'friends') {
    const friends = state.friends[String(userId)] || [];
    rows = rows.filter((r) => r.userId === String(userId) || friends.includes(r.userId));
  }
  const bestByUser = new Map();
  for (const r of rows) {
    const prev = bestByUser.get(r.userId);
    if (!prev || r.score > prev.score) bestByUser.set(r.userId, r);
  }
  return [...bestByUser.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 50)
    .map((r, idx) => ({ rank: idx + 1, name: r.name, score: r.score, userId: r.userId }));
}

export function getBadges(userId) {
  return readState().badges[String(userId)] || [];
}

export function quizParticipationCount() {
  return (readState().scores || []).length;
}
