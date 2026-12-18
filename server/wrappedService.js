/**
 * Sona Wrapped & Personal Listening Stats aggregator with per-user & period caching.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WRAPPED_CACHE_PATH = path.join(__dirname, '..', 'data', 'wrapped-cache.json');
const CACHE_TTL_MS = 15 * 60 * 1000;

function readCache() {
  try {
    if (!fs.existsSync(WRAPPED_CACHE_PATH)) return {};
    return JSON.parse(fs.readFileSync(WRAPPED_CACHE_PATH, 'utf8')) || {};
  } catch {
    return {};
  }
}

function writeCache(cache) {
  try {
    fs.mkdirSync(path.dirname(WRAPPED_CACHE_PATH), { recursive: true });
    fs.writeFileSync(WRAPPED_CACHE_PATH, `${JSON.stringify(cache, null, 2)}\n`);
  } catch {}
}

function getCutoffMs(period) {
  const now = Date.now();
  if (period === 'week') return now - 7 * 24 * 60 * 60 * 1000;
  if (period === 'month') return now - 30 * 24 * 60 * 60 * 1000;
  return now - 365 * 24 * 60 * 60 * 1000;
}

export function computeWrappedStats({ userId, period = 'year', plays = [], history = [] }) {
  const cleanPeriod = ['week', 'month', 'year'].includes(period) ? period : 'year';
  const cacheKey = `${userId || 'guest'}::${cleanPeriod}`;
  const cache = readCache();
  const hit = cache[cacheKey];
  if (hit && hit.expiresAt && Date.now() < hit.expiresAt && (!plays.length && !history.length)) {
    return hit.data;
  }

  const cutoff = getCutoffMs(cleanPeriod);
  const combined = [...(Array.isArray(plays) ? plays : []), ...(Array.isArray(history) ? history : [])];

  const songMap = new Map();
  const artistMap = new Map();
  const langMap = new Map();
  const decadeMap = new Map();
  const moodMap = new Map();
  const hourMap = new Map();
  const daySet = new Set();

  let totalSeconds = 0;

  for (const row of combined) {
    const ts = row.last_played_at || row.playedAt || row.lastPlayedAt;
    const ms = ts ? new Date(ts).getTime() : Date.now();
    if (Number.isFinite(ms) && ms < cutoff) continue;

    const secs = Number(row.listen_seconds || row.durationSec || 180);
    const count = Number(row.play_count || 1);
    totalSeconds += secs;

    const title = row.song_title || row.title || 'Unknown';
    const artist = row.song_artist || row.director || row.artist || 'Unknown Artist';
    const lang = String(row.language || 'tamil').toLowerCase();
    const genre = String(row.genre || 'Melody');
    const yr = Number(row.releaseDate || 2020);
    const decade = row.decade || (yr >= 1970 ? `${Math.floor(yr / 10) * 10}s` : '2020s');

    const sCur = songMap.get(title) || { title, artist, coverUrl: row.cover_url || row.coverUrl || '', plays: 0, seconds: 0 };
    sCur.plays += count;
    sCur.seconds += secs;
    songMap.set(title, sCur);

    const mainArtist = String(artist).split(',')[0].trim();
    artistMap.set(mainArtist, (artistMap.get(mainArtist) || 0) + secs);
    langMap.set(lang, (langMap.get(lang) || 0) + secs);
    decadeMap.set(decade, (decadeMap.get(decade) || 0) + secs);
    moodMap.set(genre, (moodMap.get(genre) || 0) + secs);

    const d = new Date(Number.isFinite(ms) ? ms : Date.now());
    const hr = d.getHours();
    hourMap.set(hr, (hourMap.get(hr) || 0) + secs);
    daySet.add(d.toISOString().slice(0, 10));
  }

  const topSongs = [...songMap.values()].sort((a, b) => b.seconds - a.seconds || b.plays - a.plays).slice(0, 5);
  const topArtists = [...artistMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, seconds]) => ({ name, seconds }));
  const topLanguage = ([...langMap.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'tamil').toUpperCase();
  const favoriteDecade = [...decadeMap.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '2020s';
  const topMood = [...moodMap.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Melody';
  const busiestHourNum = [...hourMap.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 20;
  const busiestHour = `${busiestHourNum % 12 || 12}:00 ${busiestHourNum >= 12 ? 'PM' : 'AM'}`;

  const data = {
    period: cleanPeriod,
    totalMinutes: Math.max(1, Math.round(totalSeconds / 60)),
    topSongs,
    topArtists,
    topLanguage,
    favoriteDecade,
    topMood,
    streakDays: Math.max(1, daySet.size),
    busiestHour,
    generatedAt: new Date().toISOString(),
  };

  cache[cacheKey] = { data, expiresAt: Date.now() + CACHE_TTL_MS };
  writeCache(cache);
  return data;
}
