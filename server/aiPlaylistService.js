/**
 * AI Playlist Generator — parses natural language prompts into structured filters
 * and ranks matching tracks from the catalog, with per-user rate limiting.
 */

const rateBuckets = new Map();
const WINDOW_MS = 5 * 60 * 1000;
const MAX_REQUESTS = 15;

const MOOD_KEYWORDS = {
  happy: ['happy', 'upbeat', 'party', 'dance', 'fun', 'joy', 'kuthu', 'vibe'],
  sad: ['sad', 'heartbreak', 'lonely', 'cry', 'breakup', 'pain', 'emotional'],
  romantic: ['love', 'romantic', 'romance', 'rain', 'rainy', 'evening', 'kadhal', 'date'],
  chill: ['chill', 'relax', 'drive', 'night', 'lo-fi', 'lofi', 'calm', 'sleep', 'study'],
  workout: ['workout', 'gym', 'run', 'mass', 'energetic', 'pump', 'action'],
};

const LANGUAGES = ['tamil', 'telugu', 'hindi', 'malayalam', 'kannada', 'english'];

export function checkAiRateLimit(userKey) {
  const key = String(userKey || 'anon');
  const now = Date.now();
  const bucket = (rateBuckets.get(key) || []).filter((ts) => now - ts < WINDOW_MS);
  if (bucket.length >= MAX_REQUESTS) {
    return { allowed: false, retryAfterSec: Math.ceil((WINDOW_MS - (now - bucket[0])) / 1000) };
  }
  bucket.push(now);
  rateBuckets.set(key, bucket);
  return { allowed: true, remaining: MAX_REQUESTS - bucket.length };
}

export function parsePromptToFilters(prompt = '', chips = {}) {
  const text = String(prompt || '').toLowerCase();
  const filters = {
    mood: chips.mood || null,
    language: chips.language || null,
    decade: chips.decade || null,
    activity: chips.activity || null,
    length: Number(chips.length) || 15,
    keywords: [],
  };

  if (!filters.language) {
    for (const lang of LANGUAGES) {
      if (text.includes(lang)) {
        filters.language = lang;
        break;
      }
    }
  }

  const decadeMatch = text.match(/\b(1970|1980|1990|2000|2010|2020)s?\b/);
  if (!filters.decade && decadeMatch) {
    filters.decade = `${decadeMatch[1]}s`;
  }

  if (!filters.mood) {
    for (const [mood, kws] of Object.entries(MOOD_KEYWORDS)) {
      if (kws.some((k) => text.includes(k))) {
        filters.mood = mood;
        break;
      }
    }
  }

  if (text.includes('short') || text.includes('quick')) filters.length = 10;
  if (text.includes('long') || text.includes('roadtrip')) filters.length = 25;

  filters.keywords = text
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);

  return filters;
}

export function generateAiPlaylist({ prompt = '', chips = {}, catalog = [] }) {
  const filters = parsePromptToFilters(prompt, chips);
  const pool = Array.isArray(catalog) ? catalog : [];

  const scored = pool.map((track) => {
    let score = 1;
    const blob = `${track.title || ''} ${track.artist || ''} ${track.director || ''} ${track.album || ''} ${track.genre || ''} ${track.language || ''}`.toLowerCase();

    if (filters.language && String(track.language || '').toLowerCase().includes(filters.language)) {
      score += 5;
    }
    if (filters.decade) {
      const yr = Number(track.releaseDate || 0);
      const decStart = Number(filters.decade.slice(0, 4));
      if (String(track.decade || '').toLowerCase() === filters.decade || (yr >= decStart && yr <= decStart + 9)) {
        score += 4;
      }
    }
    if (filters.mood && MOOD_KEYWORDS[filters.mood]) {
      for (const kw of MOOD_KEYWORDS[filters.mood]) {
        if (blob.includes(kw)) score += 2;
      }
    }
    for (const kw of filters.keywords) {
      if (blob.includes(kw)) score += 1.5;
    }
    return { track, score: score + Math.random() * 0.5 };
  });

  scored.sort((a, b) => b.score - a.score);
  const tracks = scored.slice(0, Math.max(5, Math.min(30, filters.length))).map((s) => s.track);

  return {
    title: prompt?.trim() ? `AI: ${prompt.trim().slice(0, 42)}` : 'AI Curated Mix',
    filters,
    tracks,
  };
}
