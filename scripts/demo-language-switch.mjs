/**
 * Demo: find the same song in other languages (Saavn search).
 * Usage: node scripts/demo-language-switch.mjs ["Arabic Kuthu"]
 */
const titleArg = process.argv.slice(2).join(' ').trim() || 'Arabic Kuthu';
const langs = ['tamil', 'telugu', 'hindi', 'malayalam', 'kannada'];
const API = process.env.DEMO_API_BASE || 'https://dobbypay-music.onrender.com';

const STOP = new Set(['from', 'the', 'and', 'ost', 'original', 'motion', 'picture', 'soundtrack', 'movie']);

async function search(query) {
  const url = `${API}/api/saavn/search?query=${encodeURIComponent(query)}&n=12`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const list = data.results || data.data || data.songs || [];
  return Array.isArray(list) ? list : [];
}

function norm(t) {
  return String(t || '')
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/&quot;/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(t) {
  return norm(t).split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w));
}

function similarity(a, b) {
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.85;
  const ta = new Set(tokens(a));
  const tb = new Set(tokens(b));
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const x of ta) if (tb.has(x)) inter += 1;
  return inter / new Set([...ta, ...tb]).size;
}

console.log(`\n🎧 Language-switch demo for: "${titleArg}"`);
console.log(`API: ${API}\n`);

const baseHits = await search(titleArg);
const seed = baseHits[0];
if (!seed) {
  console.error('No seed track found. Try another title.');
  process.exit(1);
}

const seedTitle = seed.title || seed.song || titleArg;
console.log('Now playing (seed):');
console.log(`  • ${seedTitle} — ${seed.language || '?'} — ${seed.artist || seed.primary_artists || ''}`);
console.log('');

for (const lang of langs) {
  const hits = await search(`${titleArg} ${lang}`);
  let best = null;
  let bestSim = 0;
  for (const h of hits) {
    const hLang = String(h.language || '').toLowerCase();
    if (hLang && hLang !== lang) continue;
    const sim = Math.max(
      similarity(h.title || h.song, seedTitle),
      similarity(h.title || h.song, titleArg)
    );
    if (sim > bestSim) {
      bestSim = sim;
      best = h;
    }
  }

  const shared = tokens(best?.title || best?.song).filter((t) => tokens(seedTitle).includes(t));
  if (best && (bestSim >= 0.55 || shared.length >= 2)) {
    console.log(`✅ ${lang.padEnd(10)} → ${best.title || best.song} [${best.language || lang}] (match ${(bestSim * 100).toFixed(0)}%)`);
    console.log(`   artist: ${best.artist || best.primary_artists || '—'}`);
  } else {
    console.log(`❌ ${lang.padEnd(10)} → no close title match`);
  }
}

console.log(`\nApp demo steps:`);
console.log(`  1. npm run dev:all`);
console.log(`  2. Search "${titleArg}" and play it`);
console.log(`  3. Open Now Playing → tap Telugu / Hindi / Tamil chips\n`);
