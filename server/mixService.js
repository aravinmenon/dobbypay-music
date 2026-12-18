/**
 * Daily Mix 1-4, "Because you listened to X", and "Rediscover" generator with 24h per-user cache.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CACHE_PATH = path.join(__dirname, '..', 'data', 'daily-mixes-cache.json');
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function readCache() {
  try {
    if (!fs.existsSync(CACHE_PATH)) return {};
    return JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8')) || {};
  } catch {
    return {};
  }
}

function writeCache(cache) {
  try {
    fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
    fs.writeFileSync(CACHE_PATH, `${JSON.stringify(cache, null, 2)}\n`);
  } catch {}
}

export function getOrBuildDailyMixes({ userId, history = [], likedTracks = [], catalog = [] }) {
  const key = String(userId || 'guest');
  const cache = readCache();
  const cached = cache[key];
  if (cached && cached.expiresAt && Date.now() < cached.expiresAt && Array.isArray(cached.dailyMixes)) {
    return cached;
  }

  const allTracks = Array.isArray(catalog) && catalog.length > 0 ? catalog : [];
  const recentList = Array.isArray(history) ? history : [];
  const likedList = Array.isArray(likedTracks) ? likedTracks : [];

  // Count director & language affinity from history
  const directorCounts = new Map();
  const genreCounts = new Map();
  for (const t of recentList) {
    const dir = String(t.director || t.artist || '').split(',')[0].trim();
    if (dir) directorCounts.set(dir, (directorCounts.get(dir) || 0) + 1);
    const gen = String(t.genre || '').trim();
    if (gen) genreCounts.set(gen, (genreCounts.get(gen) || 0) + 1);
  }

  const topDirectors = [...directorCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([d]) => d);

  const fallbackDirectors = ['A.R. Rahman', 'Anirudh Ravichander', 'Harris Jayaraj', 'Yuvan Shankar Raja'];
  const mixSeeds = [...new Set([...topDirectors, ...fallbackDirectors])].slice(0, 4);
  const mixColors = ['#FF6B00', '#1DB954', '#8B5CF6', '#EC4899'];

  const dailyMixes = mixSeeds.map((seed, idx) => {
    const lowerSeed = seed.toLowerCase();
    const matching = allTracks.filter((t) =>
      `${t.director || ''} ${t.artist || ''} ${t.genre || ''}`.toLowerCase().includes(lowerSeed)
    );
    const tracks = (matching.length >= 4 ? matching : allTracks.slice(idx * 6, idx * 6 + 12)).slice(0, 15);
    return {
      id: `daily-mix-${idx + 1}`,
      title: `Daily Mix ${idx + 1}`,
      subtitle: `${seed} & similar vibes`,
      seed,
      color: mixColors[idx % mixColors.length],
      tracks,
    };
  });

  // "Because you listened to X"
  const anchorTrack = recentList[0] || allTracks[0] || null;
  const becauseYouListened = anchorTrack
    ? {
        anchorTitle: anchorTrack.title,
        anchorArtist: anchorTrack.director || anchorTrack.artist || 'Artist',
        tracks: allTracks
          .filter((t) => {
            if (t.title === anchorTrack.title) return false;
            const d = String(anchorTrack.director || anchorTrack.artist || '').split(',')[0].trim().toLowerCase();
            return d && `${t.director || ''} ${t.artist || ''}`.toLowerCase().includes(d);
          })
          .slice(0, 12),
      }
    : null;

  // "Rediscover": liked songs not played recently (30+ days or not in recentList)
  const recentTitles = new Set(recentList.slice(0, 20).map((t) => String(t.title || '').toLowerCase()));
  const thirtyDaysAgo = Date.now() - 30 * ONE_DAY_MS;
  const rediscover = likedList
    .filter((t) => {
      const playedAt = t.lastPlayedAt ? new Date(t.lastPlayedAt).getTime() : 0;
      return (playedAt > 0 && playedAt < thirtyDaysAgo) || !recentTitles.has(String(t.title || '').toLowerCase());
    })
    .slice(0, 12);

  const payload = {
    userId: key,
    isColdStart: recentList.length === 0,
    dailyMixes,
    becauseYouListened,
    rediscover,
    generatedAt: new Date().toISOString(),
    expiresAt: Date.now() + ONE_DAY_MS,
  };

  cache[key] = payload;
  writeCache(cache);
  return payload;
}
