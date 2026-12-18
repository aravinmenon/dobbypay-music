/**
 * Feature usage analytics for Admin / Super Admin ListeningDashboard:
 * Tracks lyrics views, Listen Together session counts, and Daily Mix plays.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ANALYTICS_PATH = path.join(__dirname, '..', 'data', 'feature-analytics.json');

const DEFAULT_ANALYTICS = {
  lyricsViews: 0,
  listenTogetherSessions: 0,
  dailyMixPlays: 0,
  aiPlaylistsCreated: 0,
  sharedPlaylists: 0,
  downloadsCount: 0,
  carModeSessions: 0,
  wrappedShares: 0,
  followCount: 0,
  notificationsOpened: 0,
  soundscapePlays: 0,
  humSearchAttempts: 0,
  humSearchSuccesses: 0,
  podcastPlays: 0,
  friendConnections: 0,
  languageDistribution: {},
  accessibilityUsage: 0,
  premiumSubscribe: 0,
  premiumCancel: 0,
  premiumTrialStart: 0,
  premiumPaymentFail: 0,
  castSessions: 0,
  kidsProfiles: 0,
  quizStarts: 0,
  quizCompletes: 0,
  explicitTags: 0,
  updatedAt: null,
};

export function getFeatureAnalytics() {
  try {
    if (!fs.existsSync(ANALYTICS_PATH)) return { ...DEFAULT_ANALYTICS };
    const parsed = JSON.parse(fs.readFileSync(ANALYTICS_PATH, 'utf8'));
    return { ...DEFAULT_ANALYTICS, ...(parsed || {}) };
  } catch {
    return { ...DEFAULT_ANALYTICS };
  }
}

export function incrementFeatureAnalytics(eventType) {
  const state = getFeatureAnalytics();
  if (eventType === 'lyrics_view') state.lyricsViews += 1;
  if (eventType === 'listen_together_create') state.listenTogetherSessions += 1;
  if (eventType === 'daily_mix_play') state.dailyMixPlays += 1;
  if (eventType === 'ai_playlist_create') state.aiPlaylistsCreated += 1;
  if (eventType === 'shared_playlist_create') state.sharedPlaylists += 1;
  if (eventType === 'download_complete') state.downloadsCount += 1;
  if (eventType === 'car_mode_start') state.carModeSessions += 1;
  if (eventType === 'wrapped_share') state.wrappedShares += 1;
  if (eventType === 'artist_follow') state.followCount += 1;
  if (eventType === 'notification_open') state.notificationsOpened += 1;
  if (eventType === 'soundscape_play') state.soundscapePlays += 1;
  if (eventType === 'hum_attempt') state.humSearchAttempts += 1;
  if (eventType === 'hum_success') state.humSearchSuccesses += 1;
  if (eventType === 'podcast_play') state.podcastPlays += 1;
  if (eventType === 'friend_connect') state.friendConnections += 1;
  if (eventType === 'a11y_toggle') state.accessibilityUsage += 1;
  if (eventType === 'premium_subscribe') state.premiumSubscribe += 1;
  if (eventType === 'premium_cancel') state.premiumCancel += 1;
  if (eventType === 'premium_trial_start') state.premiumTrialStart += 1;
  if (eventType === 'premium_payment_fail') state.premiumPaymentFail += 1;
  if (eventType === 'cast_session') state.castSessions += 1;
  if (eventType === 'kids_profile_create') state.kidsProfiles += 1;
  if (eventType === 'quiz_start') state.quizStarts += 1;
  if (eventType === 'quiz_complete') state.quizCompletes += 1;
  if (eventType === 'explicit_tag') state.explicitTags += 1;
  if (eventType && eventType.startsWith('lang:')) {
    const lang = eventType.slice(5);
    state.languageDistribution = state.languageDistribution || {};
    state.languageDistribution[lang] = (state.languageDistribution[lang] || 0) + 1;
  }
  state.updatedAt = new Date().toISOString();
  try {
    fs.mkdirSync(path.dirname(ANALYTICS_PATH), { recursive: true });
    fs.writeFileSync(ANALYTICS_PATH, `${JSON.stringify(state, null, 2)}\n`);
  } catch {}
  return state;
}
