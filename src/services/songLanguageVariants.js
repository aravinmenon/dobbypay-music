/**
 * Find the same song in another language (dub / remake / Saavn variant).
 * Songs are not linked by ID — we search by title + target language.
 */
import { ALL_LANGUAGES } from '../data/indianMusicData';
import { searchSongsFromApi, normalizeUniqueSongTitle } from './musicApi';

export const SWITCHABLE_LANGUAGES = ALL_LANGUAGES.filter((l) => l.id !== 'all');

function langOf(track) {
  return String(track?.language || track?.language_id || '').toLowerCase().trim();
}

const STOP = new Set(['from', 'the', 'and', 'ost', 'original', 'motion', 'picture', 'soundtrack', 'movie', 'version', 'official']);

function titleTokens(title) {
  return normalizeUniqueSongTitle(title)
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

function titleSimilarity(a, b) {
  const na = normalizeUniqueSongTitle(a);
  const nb = normalizeUniqueSongTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.length >= 5 && nb.length >= 5 && (na.includes(nb) || nb.includes(na))) return 0.85;
  const ta = new Set(titleTokens(a));
  const tb = new Set(titleTokens(b));
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter += 1;
  const union = new Set([...ta, ...tb]).size;
  return union ? inter / union : 0;
}

function sameSongTitle(a, b) {
  return titleSimilarity(a, b) >= 0.45;
}

function scoreVariant(candidate, current, targetLang) {
  let score = 0;
  const cLang = langOf(candidate);
  const sim = titleSimilarity(candidate.title, current.title);
  // Also allow match on original english/tamil title stored in album/film for dubs
  const simAlbum = Math.max(
    titleSimilarity(candidate.title, current.album),
    titleSimilarity(candidate.album, current.title),
    titleSimilarity(candidate.title, `${current.title} ${current.album || ''}`)
  );
  const bestSim = Math.max(sim, simAlbum * 0.9);

  const shared = titleTokens(candidate.title).filter((t) => titleTokens(current.title).includes(t));
  if (bestSim < 0.55 && shared.length < 2) return -1; // hard reject weak 1-word overlaps
  if (cLang === targetLang) score += 50;
  else if (!cLang) score += 10;
  else score -= 20;
  score += Math.round(bestSim * 50);
  if (shared.length >= 2) score += 15;
  if (candidate.audioUrl || candidate.media_url) score += 15;
  if (candidate.isFullSong || !candidate.isPreview) score += 10;
  if (candidate.coverUrl || candidate.image) score += 5;
  const curId = String(current.saavnId || current.id || '');
  const candId = String(candidate.saavnId || candidate.id || '');
  if (curId && candId && curId === candId) score -= 100; // same recording
  return score;
}

/**
 * Search for language variants of the currently playing track.
 * @returns {{ language: string, track: object, score: number }[]}
 */
export async function findLanguageVariants(currentTrack, { languages = null, limitPerLang = 8 } = {}) {
  if (!currentTrack?.title) return [];

  const title = normalizeUniqueSongTitle(currentTrack.title) || String(currentTrack.title).trim();
  const album = String(currentTrack.album || currentTrack.film || '').trim();
  const currentLang = langOf(currentTrack);
  const targets = (languages || SWITCHABLE_LANGUAGES.map((l) => l.id)).filter(
    (id) => id && id !== 'all' && id !== currentLang
  );

  const results = [];
  await Promise.all(
    targets.map(async (lang) => {
      const queries = [
        `${title} ${lang}`,
        album ? `${title} ${album} ${lang}` : null,
        album ? `${album} ${lang}` : null,
      ].filter(Boolean);

      let best = null;
      let bestScore = 0;
      for (const q of queries) {
        try {
          const hits = await searchSongsFromApi(q, limitPerLang, lang);
          for (const hit of hits || []) {
            const hitLang = langOf(hit) || lang;
            if (hitLang && hitLang !== lang && hitLang !== 'unknown') continue;
            const scored = scoreVariant({ ...hit, language: hitLang || lang }, currentTrack, lang);
            if (scored > bestScore && scored >= 60) {
              bestScore = scored;
              best = { ...hit, language: hitLang || lang };
            }
          }
        } catch (_) {
          /* try next query */
        }
      }
      if (best) {
        results.push({ language: lang, track: best, score: bestScore });
      }
    })
  );

  return results.sort((a, b) => b.score - a.score);
}

/** Pick one best track for a target language. */
export async function findTrackInLanguage(currentTrack, targetLang) {
  const lang = String(targetLang || '').toLowerCase().trim();
  if (!currentTrack || !lang) return null;
  if (langOf(currentTrack) === lang) return currentTrack;

  const variants = await findLanguageVariants(currentTrack, { languages: [lang], limitPerLang: 12 });
  return variants[0]?.track || null;
}

export function languageMeta(langId) {
  return SWITCHABLE_LANGUAGES.find((l) => l.id === langId) || {
    id: langId,
    name: langId,
    icon: '🎵',
    color: '#FF6B00',
  };
}
