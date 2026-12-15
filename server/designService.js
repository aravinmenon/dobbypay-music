/**
 * Global design template + user-request / admin-approval workflow.
 * Persisted in data/design-state.json (works with or without MySQL).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const STATE_PATH = path.join(ROOT, 'data', 'design-state.json');

export const ALLOWED_TEMPLATES = [
  'dobbypay',
  'spotify',
  'cyberpunk',
  'sapphire',
  'sunset',
  'sona-violet',
  'sky-glass',
  'coral-pulse',
  'panda-noir',
  'vinyl-minimal',
  'warm-dusk',
  'royal-cobalt',
  'neon-orchid',
  'amber-studio',
  'echo-aurora',
  'crimson-clean',
  'holo-glass',
  'clean-air',
  'discover-dark',
  'indigo-wave',
  'teal-holo',
  'obsidian-glass',
  'aurora-glass',
  'rose-glass',
  'emerald-glass',
  'custom',
];

const DEFAULT_STATE = {
  active: {
    templateId: 'dobbypay',
    themeMode: 'dark',
    customColors: { primary: '#FF6B00', secondary: '#FF8533' },
    updatedBy: 'system',
    updatedAt: null,
  },
  userDesigns: {},
  requests: [],
};

function readState() {
  try {
    if (!fs.existsSync(STATE_PATH)) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
    return {
      active: { ...DEFAULT_STATE.active, ...(parsed.active || {}) },
      userDesigns: parsed.userDesigns && typeof parsed.userDesigns === 'object' ? parsed.userDesigns : {},
      requests: Array.isArray(parsed.requests) ? parsed.requests : [],
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function writeState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
}

function sanitizeTemplate(templateId) {
  const id = String(templateId || '').trim().toLowerCase();
  if (!ALLOWED_TEMPLATES.includes(id)) {
    throw Object.assign(new Error(`Invalid templateId. Allowed: ${ALLOWED_TEMPLATES.join(', ')}`), { status: 400 });
  }
  return id;
}

export function getActiveDesign(userId = null) {
  const state = readState();
  if (userId && state.userDesigns && state.userDesigns[String(userId)]) {
    return state.userDesigns[String(userId)];
  }
  return state.active;
}

export function getAdminDesignState() {
  return readState();
}

export function applyGlobalDesign({ templateId, themeMode = 'dark', customColors = null, actor = 'Admin' }) {
  const state = readState();
  const id = sanitizeTemplate(templateId);
  const mode = themeMode === 'light' ? 'light' : 'dark';
  state.active = {
    templateId: id,
    themeMode: mode,
    customColors: customColors || state.active.customColors,
    updatedBy: actor,
    updatedAt: new Date().toISOString(),
  };
  writeState(state);
  return state.active;
}

export function createDesignRequest({ user, templateId, themeMode = 'dark', customColors = null, note = '' }) {
  const state = readState();
  const id = sanitizeTemplate(templateId);
  const mode = themeMode === 'light' ? 'light' : 'dark';
  const reqItem = {
    id: `dr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    userId: user?.userId || user?.id || null,
    userName: user?.name || user?.email || 'User',
    userEmail: user?.email || '',
    templateId: id,
    themeMode: mode,
    customColors: customColors || null,
    note: String(note || '').slice(0, 200),
    status: 'pending', // pending | approved | rejected
    createdAt: new Date().toISOString(),
    reviewedBy: null,
    reviewedAt: null,
  };
  state.requests = [reqItem, ...state.requests].slice(0, 50);
  writeState(state);
  return reqItem;
}

export function reviewDesignRequest({ requestId, action, scope = 'user', actor = 'Admin' }) {
  const state = readState();
  const idx = state.requests.findIndex((r) => r.id === requestId);
  if (idx === -1) {
    throw Object.assign(new Error('Design request not found'), { status: 404 });
  }
  const reqItem = state.requests[idx];
  const act = String(action || '').toLowerCase();
  if (act !== 'approve' && act !== 'reject') {
    throw Object.assign(new Error('action must be approve or reject'), { status: 400 });
  }

  reqItem.status = act === 'approve' ? 'approved' : 'rejected';
  reqItem.scope = scope === 'global' ? 'global' : 'user';
  reqItem.reviewedBy = actor;
  reqItem.reviewedAt = new Date().toISOString();

  if (act === 'approve') {
    const appliedDesign = {
      templateId: reqItem.templateId,
      themeMode: reqItem.themeMode || 'dark',
      customColors: reqItem.customColors || state.active.customColors,
      updatedBy: `${actor} (approved ${reqItem.userName})`,
      updatedAt: new Date().toISOString(),
      scope: reqItem.scope,
      userId: reqItem.userId || null,
    };
    if (reqItem.userId) {
      state.userDesigns = state.userDesigns || {};
      state.userDesigns[String(reqItem.userId)] = appliedDesign;
    }
    if (scope === 'global' || !reqItem.userId) {
      state.active = appliedDesign;
    }
  }

  writeState(state);
  return { request: reqItem, active: state.active, userDesign: reqItem.userId ? state.userDesigns?.[String(reqItem.userId)] : null };
}
