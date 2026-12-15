import { CURATED_TRACKS } from '../data/indianMusicData';
import { searchSongsFromApi, searchByLanguageAndDecade, dedupeTracksBySong } from './musicApi';

export const MOOD_RADIOS = [
  {
    id: 'happy',
    title: 'Happy Vibes',
    subtitle: 'Upbeat & feel-good hits',
    color: '#F59E0B',
    keywords: ['dance', 'party', 'pop', 'kuthu', 'happy', 'vibe'],
    apiQuery: 'tamil upbeat happy dance hits',
  },
  {
    id: 'sad',
    title: 'Sad & Soulful',
    subtitle: 'Heartbreak & deep feels',
    color: '#6366F1',
    keywords: ['sad', 'emotional', 'soul', 'breakup', 'pain', 'bgm'],
    apiQuery: 'tamil sad emotional melody songs',
  },
  {
    id: 'romantic',
    title: 'Romantic Love',
    subtitle: 'Timeless love melodies',
    color: '#EC4899',
    keywords: ['romance', 'melody', 'love', 'duet', 'kadhal'],
    apiQuery: 'tamil romantic love melody hits',
  },
  {
    id: 'energetic',
    title: 'High Energy',
    subtitle: 'Mass anthems & drops',
    color: '#EF4444',
    keywords: ['mass', 'rock', 'rap', 'kuthu', 'energetic', 'action'],
    apiQuery: 'anirudh mass energetic tamil hits',
  },
  {
    id: 'relaxing',
    title: 'Chill & Relax',
    subtitle: 'Lo-Fi, acoustic & calm',
    color: '#10B981',
    keywords: ['lo-fi', 'chill', 'acoustic', 'flute', 'melody', 'rain'],
    apiQuery: 'tamil chill acoustic lo-fi melodies',
  },
  {
    id: 'workout',
    title: 'Workout Pump',
    subtitle: 'Adrenaline & gym beats',
    color: '#F97316',
    keywords: ['mass', 'dance', 'gym', 'workout', 'hiphop', 'beat'],
    apiQuery: 'tamil workout gym motivation hits',
  },
];

export const DECADE_RADIOS = [
  { id: '1970s', title: '1970s Classics', subtitle: 'Golden evergreen retro', color: '#D97706', minYear: 1970, maxYear: 1979 },
  { id: '1980s', title: '1980s Ilaiyaraaja Era', subtitle: 'Symphonic & folk gold', color: '#E11D48', minYear: 1980, maxYear: 1989 },
  { id: '1990s', title: '1990s Magic', subtitle: 'Rahman & 90s nostalgia', color: '#8B5CF6', minYear: 1990, maxYear: 1999 },
  { id: '2000s', title: '2000s Melodies', subtitle: 'Harris, Yuvan & ARR', color: '#0EA5E9', minYear: 2000, maxYear: 2009 },
  { id: '2010s', title: '2010s Chartbusters', subtitle: 'Anirudh & modern hits', color: '#10B981', minYear: 2010, maxYear: 2019 },
  { id: '2020s', title: '2020s Latest', subtitle: 'Viral & trending now', color: '#EC4899', minYear: 2020, maxYear: 2029 },
];

function shuffleList(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function buildMoodRadioQueue(moodId) {
  const mood = MOOD_RADIOS.find((m) => m.id === moodId) || MOOD_RADIOS[0];
  const localMatches = CURATED_TRACKS.filter((t) => {
    const hay = `${t.title || ''} ${t.genre || ''} ${t.album || ''} ${t.artist || ''}`.toLowerCase();
    return mood.keywords.some((kw) => hay.includes(kw));
  });

  let apiMatches = [];
  try {
    apiMatches = await searchSongsFromApi(mood.apiQuery, 20, 'tamil');
  } catch (_) {}

  const combined = dedupeTracksBySong([
    ...(Array.isArray(apiMatches) ? apiMatches : []),
    ...localMatches,
  ]);

  if (combined.length < 10) {
    return shuffleList(dedupeTracksBySong([...combined, ...CURATED_TRACKS.slice(0, 20)])).slice(0, 25);
  }
  return shuffleList(combined).slice(0, 30);
}

export async function buildDecadeRadioQueue(decadeId) {
  const decade = DECADE_RADIOS.find((d) => d.id === decadeId) || DECADE_RADIOS[2];
  const localMatches = CURATED_TRACKS.filter((t) => {
    if (String(t.decade || '').toLowerCase() === decade.id) return true;
    const yr = Number(t.releaseDate || 0);
    return yr >= decade.minYear && yr <= decade.maxYear;
  });

  let apiMatches = [];
  try {
    apiMatches = await searchByLanguageAndDecade('tamil', decade.id, 25);
  } catch (_) {}

  const combined = dedupeTracksBySong([
    ...(Array.isArray(apiMatches) ? apiMatches : []),
    ...localMatches,
  ]);

  if (combined.length < 8) {
    return shuffleList(dedupeTracksBySong([...combined, ...CURATED_TRACKS.slice(0, 15)])).slice(0, 25);
  }
  return shuffleList(combined).slice(0, 30);
}
