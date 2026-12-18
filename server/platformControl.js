/**
 * Super Admin Platform Control:
 * - Feature Switches (live on/off toggles for UI features without code deploys)
 * - Audit Log (records who changed what and when across Admin & Super Admin)
 * Persisted in data/platform-control.json (works with or without MySQL).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const STATE_PATH = path.join(ROOT, 'data', 'platform-control.json');

export const DEFAULT_FEATURE_FLAGS = {
  walletVip: false,
  videosPage: false,
  apkDownload: true,
  designRequests: true,
  premiumCheckout: true,
  castConnect: true,
  familyProfiles: true,
  musicQuiz: true,
};

const DEFAULT_STATE = {
  flags: { ...DEFAULT_FEATURE_FLAGS },
  auditLogs: [],
  updatedAt: null,
};

function readState() {
  try {
    if (!fs.existsSync(STATE_PATH)) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
    return {
      flags: { ...DEFAULT_FEATURE_FLAGS, ...(parsed.flags || {}) },
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      updatedAt: parsed.updatedAt || null,
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function writeState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
}

export function getFeatureFlags() {
  return readState().flags;
}

export function getPlatformControlState() {
  return readState();
}

export function appendAuditLog({ actor = 'System', role = 'staff', action = '', target = '', details = '' }) {
  const state = readState();
  const entry = {
    id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    actor: String(actor || 'Staff').slice(0, 80),
    role: String(role || 'staff').slice(0, 32),
    action: String(action || 'update').slice(0, 80),
    target: String(target || '').slice(0, 120),
    details: String(details || '').slice(0, 240),
  };
  state.auditLogs = [entry, ...state.auditLogs].slice(0, 200);
  writeState(state);
  return entry;
}

export function updateFeatureFlags(patch = {}, { actor = 'Super Admin', role = 'super_admin' } = {}) {
  const state = readState();
  const changed = [];
  for (const key of Object.keys(DEFAULT_FEATURE_FLAGS)) {
    if (typeof patch[key] === 'boolean' && state.flags[key] !== patch[key]) {
      state.flags[key] = patch[key];
      changed.push(`${key}=${patch[key] ? 'ON' : 'OFF'}`);
    }
  }
  state.updatedAt = new Date().toISOString();
  if (changed.length > 0) {
    state.auditLogs = [
      {
        id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        at: state.updatedAt,
        actor: String(actor).slice(0, 80),
        role: String(role).slice(0, 32),
        action: 'feature_switch',
        target: 'platform_flags',
        details: changed.join(', '),
      },
      ...state.auditLogs,
    ].slice(0, 200);
  }
  writeState(state);
  return state;
}
