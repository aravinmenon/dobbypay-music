/**
 * Family profiles, Kids Mode, parental PIN, listening limits, bedtime lock.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { incrementFeatureAnalytics } from './featureAnalyticsService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_PATH = path.join(__dirname, '..', 'data', 'family-state.json');
const MAX_PROFILES = 5;
const PIN_MAX_ATTEMPTS = 5;

function hashPin(pin, salt) {
  return crypto.createHash('sha256').update(`${salt}:${pin}`).digest('hex');
}

function emptyAccount(userId) {
  return {
    userId: String(userId),
    pinHash: null,
    pinSalt: null,
    pinFailCount: 0,
    pinLockedUntil: null,
    activeProfileId: null,
    profiles: [],
    parental: {
      allowedCategories: ['kids', 'nursery', 'cartoon', 'family'],
      blockedExplicit: true,
    },
    listening: {},
  };
}

function readAll() {
  try {
    if (!fs.existsSync(STATE_PATH)) return { accounts: {} };
    return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')) || { accounts: {} };
  } catch {
    return { accounts: {} };
  }
}

function writeAll(data) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, `${JSON.stringify(data, null, 2)}\n`);
}

function getAccount(userId) {
  const all = readAll();
  if (!all.accounts[String(userId)]) {
    all.accounts[String(userId)] = emptyAccount(userId);
    writeAll(all);
  }
  return { all, account: all.accounts[String(userId)] };
}

function publicProfile(p) {
  if (!p) return null;
  const { history, likes, playlists, ...rest } = p;
  return {
    ...rest,
    historyCount: (history || []).length,
    likesCount: (likes || []).length,
    playlistsCount: (playlists || []).length,
  };
}

export function listProfiles(userId) {
  const { account } = getAccount(userId);
  return {
    profiles: (account.profiles || []).map(publicProfile),
    activeProfileId: account.activeProfileId,
    hasPin: !!account.pinHash,
    parental: account.parental,
  };
}

export function createProfile(userId, { name, avatar, kids = false }) {
  const { all, account } = getAccount(userId);
  if ((account.profiles || []).length >= MAX_PROFILES) {
    return { ok: false, error: `Maximum ${MAX_PROFILES} profiles per account` };
  }
  const profile = {
    id: `prof_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: String(name || 'Profile').slice(0, 40),
    avatar: String(avatar || '🎧').slice(0, 8),
    kids: !!kids,
    history: [],
    likes: [],
    playlists: [],
    dailyLimitMinutes: kids ? 60 : null,
    bedtimeHour: kids ? 21 : null,
    createdAt: new Date().toISOString(),
  };
  account.profiles.push(profile);
  if (!account.activeProfileId) account.activeProfileId = profile.id;
  if (kids) incrementFeatureAnalytics('kids_profile_create');
  writeAll(all);
  return { ok: true, profile: publicProfile(profile) };
}

export function setActiveProfile(userId, profileId, { pin } = {}) {
  const { all, account } = getAccount(userId);
  const profile = account.profiles.find((p) => p.id === profileId);
  if (!profile) return { ok: false, error: 'Profile not found' };

  const current = account.profiles.find((p) => p.id === account.activeProfileId);
  // Leaving kids mode requires PIN
  if (current?.kids && !profile.kids) {
    const pinCheck = verifyPin(userId, pin);
    if (!pinCheck.ok) return pinCheck;
  }
  account.activeProfileId = profileId;
  writeAll(all);
  return { ok: true, activeProfileId: profileId, profile: publicProfile(profile) };
}

export function setParentalPin(userId, pin, { currentPin } = {}) {
  const digits = String(pin || '').replace(/\D/g, '');
  if (digits.length < 4 || digits.length > 6) {
    return { ok: false, error: 'PIN must be 4–6 digits' };
  }
  const { all, account } = getAccount(userId);
  if (account.pinHash) {
    const check = verifyPin(userId, currentPin);
    if (!check.ok) return check;
  }
  const salt = crypto.randomBytes(8).toString('hex');
  account.pinSalt = salt;
  account.pinHash = hashPin(digits, salt);
  account.pinFailCount = 0;
  account.pinLockedUntil = null;
  writeAll(all);
  return { ok: true, hasPin: true };
}

export function verifyPin(userId, pin) {
  const { all, account } = getAccount(userId);
  if (!account.pinHash) return { ok: false, error: 'PIN not set' };
  if (account.pinLockedUntil && Date.now() < new Date(account.pinLockedUntil).getTime()) {
    return { ok: false, error: 'PIN locked. Try again later.', locked: true };
  }
  const digits = String(pin || '').replace(/\D/g, '');
  const ok = hashPin(digits, account.pinSalt) === account.pinHash;
  if (!ok) {
    account.pinFailCount = (account.pinFailCount || 0) + 1;
    if (account.pinFailCount >= PIN_MAX_ATTEMPTS) {
      account.pinLockedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      account.pinFailCount = 0;
    }
    writeAll(all);
    return { ok: false, error: 'Incorrect PIN' };
  }
  account.pinFailCount = 0;
  account.pinLockedUntil = null;
  writeAll(all);
  return { ok: true };
}

export function updateProfileSettings(userId, profileId, patch, { pin } = {}) {
  const pinCheck = verifyPin(userId, pin);
  if (!pinCheck.ok) return pinCheck;
  const { all, account } = getAccount(userId);
  const profile = account.profiles.find((p) => p.id === profileId);
  if (!profile) return { ok: false, error: 'Profile not found' };
  if (patch.dailyLimitMinutes !== undefined) {
    profile.dailyLimitMinutes = patch.dailyLimitMinutes === null ? null : Math.max(5, Math.min(480, Number(patch.dailyLimitMinutes)));
  }
  if (patch.bedtimeHour !== undefined) {
    profile.bedtimeHour =
      patch.bedtimeHour === null ? null : Math.max(0, Math.min(23, Number(patch.bedtimeHour)));
  }
  if (patch.name) profile.name = String(patch.name).slice(0, 40);
  if (patch.avatar) profile.avatar = String(patch.avatar).slice(0, 8);
  writeAll(all);
  return { ok: true, profile: publicProfile(profile) };
}

export function updateParentalControls(userId, parental, { pin } = {}) {
  const pinCheck = verifyPin(userId, pin);
  if (!pinCheck.ok) return pinCheck;
  const { all, account } = getAccount(userId);
  account.parental = {
    ...account.parental,
    ...(parental || {}),
  };
  writeAll(all);
  return { ok: true, parental: account.parental };
}

export function recordProfileListen(userId, { profileId, seconds = 0, trackId, title }) {
  const { all, account } = getAccount(userId);
  const pid = profileId || account.activeProfileId;
  const profile = account.profiles.find((p) => p.id === pid);
  if (!profile) return { ok: false };

  const day = new Date().toISOString().slice(0, 10);
  account.listening[pid] = account.listening[pid] || {};
  account.listening[pid][day] = (account.listening[pid][day] || 0) + Math.max(0, Number(seconds) || 0);

  if (trackId) {
    profile.history = [{ trackId, title, at: new Date().toISOString() }, ...(profile.history || [])].slice(0, 100);
  }

  const minutesToday = Math.floor((account.listening[pid][day] || 0) / 60);
  const limitHit = profile.dailyLimitMinutes != null && minutesToday >= profile.dailyLimitMinutes;
  const hour = new Date().getHours();
  const bedtimeLock =
    profile.kids && profile.bedtimeHour != null && hour >= Number(profile.bedtimeHour);

  writeAll(all);
  return {
    ok: true,
    minutesToday,
    limitHit,
    bedtimeLock,
    dailyLimitMinutes: profile.dailyLimitMinutes,
  };
}

export function getKidsGate(userId) {
  const { account } = getAccount(userId);
  const profile = account.profiles.find((p) => p.id === account.activeProfileId);
  if (!profile?.kids) {
    return { kids: false, hideSocial: false, hideHumSearch: false, hideComments: false, filterExplicit: false };
  }
  const day = new Date().toISOString().slice(0, 10);
  const seconds = account.listening[profile.id]?.[day] || 0;
  const minutesToday = Math.floor(seconds / 60);
  const hour = new Date().getHours();
  return {
    kids: true,
    profile: publicProfile(profile),
    hideSocial: true,
    hideHumSearch: true,
    hideComments: true,
    filterExplicit: true,
    allowedCategories: account.parental?.allowedCategories || ['kids'],
    minutesToday,
    dailyLimitMinutes: profile.dailyLimitMinutes,
    limitHit: profile.dailyLimitMinutes != null && minutesToday >= profile.dailyLimitMinutes,
    bedtimeLock: profile.bedtimeHour != null && hour >= Number(profile.bedtimeHour),
    bedtimeHour: profile.bedtimeHour,
  };
}

export function parentalWeeklySummary(userId) {
  const { account } = getAccount(userId);
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }
  const kids = (account.profiles || []).filter((p) => p.kids);
  return kids.map((p) => {
    const byDay = days.map((day) => ({
      day,
      minutes: Math.floor(((account.listening[p.id] || {})[day] || 0) / 60),
    }));
    return {
      profile: publicProfile(p),
      totalMinutes: byDay.reduce((s, x) => s + x.minutes, 0),
      byDay,
    };
  });
}

export function kidsProfilesCount() {
  const all = readAll();
  let n = 0;
  for (const acc of Object.values(all.accounts || {})) {
    n += (acc.profiles || []).filter((p) => p.kids).length;
  }
  return n;
}
