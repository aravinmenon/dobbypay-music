/**
 * Podcasts & Audiobooks Service — RSS feed ingestion, episode caching,
 * admin audiobook chapters upload, subscriptions, and separate podcast play stats.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STATE_PATH = path.join(__dirname, '..', 'data', 'podcasts-state.json');

const SEED_SHOWS = [
  {
    id: 'pod-tamil-stories',
    type: 'podcast',
    title: 'Tamil Cinema & Music Stories',
    author: 'DobbyPay Originals',
    category: 'Music & Culture',
    language: 'tamil',
    coverUrl: 'https://images.unsplash.com/photo-1478737270239-2f02b77fc618?w=400&auto=format&fit=crop&q=80',
    description: 'Deep dives into iconic Tamil film soundtracks, composers, and behind-the-scenes studio stories.',
    episodes: [
      { id: 'ep-1', title: 'Ep 1: The 90s Rahman Synth Revolution', durationSec: 940, duration: '15:40', audioUrl: 'https://archive.org/download/anirudh-hit-songs-tamil-128k/A-Love-Blossoms-Instrumental.mp3', publishedAt: '2026-12-01' },
      { id: 'ep-2', title: 'Ep 2: Ilaiyaraaja & Live Orchestra', durationSec: 1120, duration: '18:40', audioUrl: 'https://archive.org/download/anirudh-hit-songs-tamil-128k/Aaacha-Paatcha-MassTamilan.com.mp3', publishedAt: '2026-12-10' },
    ],
  },
  {
    id: 'book-ponniyin',
    type: 'audiobook',
    title: 'Ponniyin Selvan (Audio Chapters)',
    author: 'Kalki Krishnamurthy',
    category: 'History & Fiction',
    language: 'tamil',
    coverUrl: 'https://images.unsplash.com/photo-1519682337058-a94d519337bc?w=400&auto=format&fit=crop&q=80',
    description: 'Classic historical epic narrated in immersive chapter-by-chapter audio.',
    episodes: [
      { id: 'ch-1', title: 'Chapter 1: Aadi Perukku Festival', durationSec: 840, duration: '14:00', audioUrl: 'https://archive.org/download/anirudh-hit-songs-tamil-128k/Aada%20Sonnaal.mp3', publishedAt: '2026-11-20' },
      { id: 'ch-2', title: 'Chapter 2: The Journey to Kadambur', durationSec: 910, duration: '15:10', audioUrl: 'https://archive.org/download/anirudh-hit-songs-tamil-128k/Aadaatha-Manamum-MassTamilan.fm.mp3', publishedAt: '2026-11-28' },
    ],
  },
  {
    id: 'pod-tech-india',
    type: 'podcast',
    title: 'Tech & Creators India',
    author: 'Studio South',
    category: 'Technology',
    language: 'english',
    coverUrl: 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?w=400&auto=format&fit=crop&q=80',
    description: 'Weekly conversations with builders, musicians, and independent podcasters across India.',
    episodes: [
      { id: 'ep-t1', title: 'Building Offline-First Audio Apps', durationSec: 780, duration: '13:00', audioUrl: 'https://archive.org/download/anirudh-hit-songs-tamil-128k/Aadi-Varattum-MassTamilan.com.mp3', publishedAt: '2026-12-12' },
    ],
  },
];

function readState() {
  try {
    if (!fs.existsSync(STATE_PATH)) {
      return { shows: SEED_SHOWS, subscriptions: {}, podcastPlays: 0 };
    }
    const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
    return {
      shows: Array.isArray(parsed.shows) && parsed.shows.length ? parsed.shows : SEED_SHOWS,
      subscriptions: parsed.subscriptions || {},
      podcastPlays: Number(parsed.podcastPlays) || 0,
    };
  } catch {
    return { shows: SEED_SHOWS, subscriptions: {}, podcastPlays: 0 };
  }
}

function writeState(state) {
  try {
    fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
    fs.writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
  } catch {}
}

export function listPodcasts({ category = 'all', language = 'all', search = '' } = {}) {
  const state = readState();
  const q = String(search || '').trim().toLowerCase();
  const shows = state.shows.filter((s) => {
    if (category !== 'all' && String(s.category || '').toLowerCase() !== category.toLowerCase()) return false;
    if (language !== 'all' && String(s.language || '').toLowerCase() !== language.toLowerCase()) return false;
    if (q && !`${s.title} ${s.author} ${s.description}`.toLowerCase().includes(q)) return false;
    return true;
  });
  return { shows, podcastPlays: state.podcastPlays };
}

export function togglePodcastSubscription(userId, showId) {
  const state = readState();
  const key = String(userId || 'guest');
  const cur = state.subscriptions[key] || [];
  const exists = cur.includes(showId);
  state.subscriptions[key] = exists ? cur.filter((id) => id !== showId) : [...cur, showId];
  writeState(state);
  return { subscriptions: state.subscriptions[key], isSubscribed: !exists };
}

export function getUserSubscriptions(userId) {
  const state = readState();
  return state.subscriptions[String(userId || 'guest')] || [];
}

export async function ingestRssPodcast({ rssUrl, language = 'english', category = 'Podcast' }) {
  const resp = await fetch(rssUrl, { headers: { 'User-Agent': 'DobbyPayMusic/1.0' } });
  if (!resp.ok) throw new Error(`RSS fetch failed (${resp.status})`);
  const xml = await resp.text();
  const titleMatch = xml.match(/<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/i);
  const showTitle = titleMatch ? titleMatch[1].trim() : 'Imported Podcast';

  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRegex.exec(xml)) !== null && items.length < 15) {
    const block = m[1];
    const epTitle = (block.match(/<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/i)?.[1] || 'Episode').trim();
    const encUrl = block.match(/<enclosure[^>]+url=["']([^"']+)["']/i)?.[1] || '';
    if (encUrl) {
      items.push({
        id: `rss_${Date.now()}_${items.length}`,
        title: epTitle,
        durationSec: 600,
        duration: '10:00',
        audioUrl: encUrl,
        publishedAt: new Date().toISOString().slice(0, 10),
      });
    }
  }

  const state = readState();
  const newShow = {
    id: `pod_${Date.now().toString(36)}`,
    type: 'podcast',
    title: showTitle,
    author: 'RSS Feed',
    category,
    language,
    coverUrl: 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?w=400&auto=format&fit=crop&q=80',
    description: `Imported from ${rssUrl}`,
    episodes: items,
  };
  state.shows = [newShow, ...state.shows];
  writeState(state);
  return newShow;
}

export function createAdminAudiobook({ title, author, category = 'Audiobook', language = 'tamil', description = '', chapters = [] }) {
  const state = readState();
  const newBook = {
    id: `book_${Date.now().toString(36)}`,
    type: 'audiobook',
    title: String(title || 'Untitled Audiobook').trim(),
    author: String(author || 'Author').trim(),
    category,
    language,
    coverUrl: 'https://images.unsplash.com/photo-1519682337058-a94d519337bc?w=400&auto=format&fit=crop&q=80',
    description,
    episodes: (Array.isArray(chapters) ? chapters : []).map((ch, i) => ({
      id: `ch_${Date.now()}_${i}`,
      title: ch.title || `Chapter ${i + 1}`,
      durationSec: Number(ch.durationSec) || 600,
      duration: ch.duration || '10:00',
      audioUrl: ch.audioUrl || '',
      publishedAt: new Date().toISOString().slice(0, 10),
    })),
  };
  state.shows = [newBook, ...state.shows];
  writeState(state);
  return newBook;
}

export function recordPodcastPlayStat() {
  const state = readState();
  state.podcastPlays = (Number(state.podcastPlays) || 0) + 1;
  writeState(state);
  return state.podcastPlays;
}
