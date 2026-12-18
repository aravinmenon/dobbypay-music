/**
 * Premium plans, subscriptions, promos, trials, entitlements, invoices.
 * MySQL when available; JSON fallback under data/premium-state.json.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import pool, { isDatabaseOnline } from './db.js';
import { getPaymentProviderSync } from './payments/provider.js';
import { appendAuditLog } from './platformControl.js';
import { incrementFeatureAnalytics } from './featureAnalyticsService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_PATH = path.join(__dirname, '..', 'data', 'premium-state.json');
const GRACE_DAYS = 3;
const TRIAL_DAYS = 7;
const FREE_SKIP_LIMIT = 6;

export const DEFAULT_PLANS = [
  {
    id: 'free',
    name: 'Free',
    tier: 'free',
    interval: 'none',
    priceInr: 0,
    currency: 'INR',
    active: true,
    perks: {
      adFree: false,
      unlimitedDownloads: false,
      highQualityAudio: false,
      maxBitrateKbps: 160,
      unlimitedSkips: false,
      skipLimitPerHour: FREE_SKIP_LIMIT,
    },
    description: 'Limited skips and audio ads between tracks.',
  },
  {
    id: 'premium_monthly',
    name: 'Premium Monthly',
    tier: 'premium',
    interval: 'monthly',
    priceInr: 119,
    currency: 'INR',
    active: true,
    perks: {
      adFree: true,
      unlimitedDownloads: true,
      highQualityAudio: true,
      maxBitrateKbps: 320,
      unlimitedSkips: true,
      skipLimitPerHour: null,
    },
    description: 'Ad-free listening, unlimited downloads & skips, up to 320 kbps.',
  },
  {
    id: 'premium_yearly',
    name: 'Premium Yearly',
    tier: 'premium',
    interval: 'yearly',
    priceInr: 1189,
    currency: 'INR',
    active: true,
    perks: {
      adFree: true,
      unlimitedDownloads: true,
      highQualityAudio: true,
      maxBitrateKbps: 320,
      unlimitedSkips: true,
      skipLimitPerHour: null,
    },
    description: 'Best value — 2 months free vs monthly.',
  },
  {
    id: 'premium_student',
    name: 'Premium Student',
    tier: 'premium',
    interval: 'monthly',
    priceInr: 59,
    currency: 'INR',
    active: true,
    student: true,
    perks: {
      adFree: true,
      unlimitedDownloads: true,
      highQualityAudio: true,
      maxBitrateKbps: 320,
      unlimitedSkips: true,
      skipLimitPerHour: null,
    },
    description: 'Discounted for verified students.',
  },
  {
    id: 'premium_family',
    name: 'Premium Family',
    tier: 'premium',
    interval: 'monthly',
    priceInr: 179,
    currency: 'INR',
    active: true,
    family: true,
    maxProfiles: 6,
    perks: {
      adFree: true,
      unlimitedDownloads: true,
      highQualityAudio: true,
      maxBitrateKbps: 320,
      unlimitedSkips: true,
      skipLimitPerHour: null,
    },
    description: 'Up to 6 profiles under one subscription.',
  },
];

function emptyState() {
  return {
    plans: structuredClone(DEFAULT_PLANS),
    subscriptions: {},
    orders: {},
    invoices: [],
    promos: {
      WELCOME7: { code: 'WELCOME7', percentOff: 100, trialDays: 7, maxRedemptions: 5000, redeemedBy: [], active: true },
      DOBBY50: { code: 'DOBBY50', percentOff: 50, trialDays: 0, maxRedemptions: 1000, redeemedBy: [], active: true },
    },
    trialFingerprints: {},
    skipCounters: {},
    refunds: [],
    updatedAt: null,
  };
}

function readState() {
  try {
    if (!fs.existsSync(STATE_PATH)) return emptyState();
    const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
    const base = emptyState();
    return {
      ...base,
      ...parsed,
      plans: Array.isArray(parsed.plans) && parsed.plans.length ? parsed.plans : base.plans,
      subscriptions: parsed.subscriptions || {},
      orders: parsed.orders || {},
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
      promos: { ...base.promos, ...(parsed.promos || {}) },
      trialFingerprints: parsed.trialFingerprints || {},
      skipCounters: parsed.skipCounters || {},
      refunds: Array.isArray(parsed.refunds) ? parsed.refunds : [],
    };
  } catch {
    return emptyState();
  }
}

function writeState(state) {
  state.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
}

function addInterval(date, interval) {
  const d = new Date(date);
  if (interval === 'yearly') d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d;
}

function fingerprintKey({ deviceId, ip }) {
  // Device + network fingerprint only (not userId) to block multi-account trial abuse
  return crypto
    .createHash('sha256')
    .update(`${deviceId || 'nodevice'}|${ip || 'noip'}`)
    .digest('hex')
    .slice(0, 32);
}

export function listPlans() {
  return readState().plans.filter((p) => p.active !== false);
}

export function getPlan(planId) {
  return readState().plans.find((p) => p.id === planId) || null;
}

export function updatePlans(plans, actorMeta = {}) {
  const state = readState();
  if (!Array.isArray(plans) || !plans.length) throw new Error('plans array required');
  state.plans = plans;
  writeState(state);
  appendAuditLog({
    actor: actorMeta.actor || 'Super Admin',
    role: actorMeta.role || 'super_admin',
    action: 'plans_update',
    target: 'premium_plans',
    details: `${plans.length} plans`,
  });
  return state.plans;
}

function normalizeSubscription(sub) {
  if (!sub) return null;
  const now = Date.now();
  const periodEnd = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : 0;
  const graceEnd = sub.gracePeriodEnd ? new Date(sub.gracePeriodEnd).getTime() : 0;
  let status = sub.status;
  if (status === 'active' && periodEnd && now > periodEnd) {
    status = graceEnd && now <= graceEnd ? 'grace' : 'expired';
  }
  if (status === 'cancelled' && periodEnd && now <= periodEnd) {
    status = 'active_until_period_end';
  }
  const plan = getPlan(sub.planId) || DEFAULT_PLANS.find((p) => p.id === 'free');
  const entitled =
    status === 'active' ||
    status === 'trialing' ||
    status === 'grace' ||
    status === 'active_until_period_end' ||
    status === 'manual_grant';
  return {
    ...sub,
    status,
    entitled: !!entitled && plan?.tier === 'premium',
    plan,
  };
}

export function getSubscription(userId) {
  const state = readState();
  const raw = state.subscriptions[String(userId)];
  if (!raw) {
    return normalizeSubscription({
      userId: String(userId),
      planId: 'free',
      status: 'active',
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
    });
  }
  return normalizeSubscription(raw);
}

export function getEntitlements(userId) {
  const sub = getSubscription(userId);
  const plan = sub.plan || DEFAULT_PLANS[0];
  const premium = !!sub.entitled;
  const perks = premium ? plan.perks : DEFAULT_PLANS[0].perks;
  return {
    userId: String(userId),
    planId: plan.id,
    tier: premium ? 'premium' : 'free',
    status: sub.status,
    entitled: premium,
    renewalDate: sub.currentPeriodEnd || null,
    cancelAtPeriodEnd: !!sub.cancelAtPeriodEnd,
    trialEndsAt: sub.trialEndsAt || null,
    gracePeriodEnd: sub.gracePeriodEnd || null,
    perks: {
      adFree: !!perks.adFree,
      unlimitedDownloads: !!perks.unlimitedDownloads,
      highQualityAudio: !!perks.highQualityAudio,
      maxBitrateKbps: perks.maxBitrateKbps || (premium ? 320 : 160),
      unlimitedSkips: !!perks.unlimitedSkips,
      skipLimitPerHour: perks.unlimitedSkips ? null : (perks.skipLimitPerHour ?? FREE_SKIP_LIMIT),
    },
    cachedAt: new Date().toISOString(),
  };
}

export function listInvoices(userId) {
  return readState()
    .invoices.filter((i) => String(i.userId) === String(userId))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export function applyPromo(code, userId) {
  const state = readState();
  const promo = state.promos[String(code || '').trim().toUpperCase()];
  if (!promo || !promo.active) return { ok: false, error: 'Invalid promo code' };
  if (promo.redeemedBy.includes(String(userId))) {
    return { ok: false, error: 'Promo already used on this account' };
  }
  if (promo.redeemedBy.length >= (promo.maxRedemptions || 999999)) {
    return { ok: false, error: 'Promo fully redeemed' };
  }
  return {
    ok: true,
    promo: {
      code: promo.code,
      percentOff: promo.percentOff || 0,
      trialDays: promo.trialDays || 0,
    },
  };
}

export function startFreeTrial({ userId, deviceId, ip, planId = 'premium_monthly' }) {
  const state = readState();
  const existing = state.subscriptions[String(userId)];
  if (existing && ['active', 'trialing', 'grace', 'manual_grant'].includes(existing.status)) {
    return { ok: false, error: 'Already subscribed or on trial' };
  }
  const fp = fingerprintKey({ deviceId, ip });
  if (state.trialFingerprints[fp]) {
    return { ok: false, error: 'Trial already used on this device/network (abuse protection)' };
  }
  // Also block if this account already used any trial fingerprint
  if (Object.values(state.trialFingerprints).some((v) => String(v?.userId) === String(userId))) {
    return { ok: false, error: 'Trial already used on this account' };
  }
  const plan = getPlan(planId) || getPlan('premium_monthly');
  const now = new Date();
  const trialEnd = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
  const sub = {
    userId: String(userId),
    planId: plan.id,
    status: 'trialing',
    trialEndsAt: trialEnd.toISOString(),
    currentPeriodEnd: trialEnd.toISOString(),
    cancelAtPeriodEnd: false,
    startedAt: now.toISOString(),
    provider: 'trial',
  };
  state.subscriptions[String(userId)] = sub;
  state.trialFingerprints[fp] = { userId: String(userId), at: now.toISOString() };
  writeState(state);
  incrementFeatureAnalytics('premium_trial_start');
  return { ok: true, subscription: normalizeSubscription(sub), entitlements: getEntitlements(userId) };
}

export async function createCheckoutOrder({
  userId,
  planId,
  promoCode,
  email,
  name,
}) {
  const plan = getPlan(planId);
  if (!plan || plan.tier !== 'premium') return { ok: false, error: 'Invalid premium plan' };
  let amountInr = Number(plan.priceInr) || 0;
  let promo = null;
  if (promoCode) {
    const applied = applyPromo(promoCode, userId);
    if (!applied.ok) return applied;
    promo = applied.promo;
    amountInr = Math.max(0, Math.round(amountInr * (1 - (promo.percentOff || 0) / 100)));
  }
  const amountPaise = Math.round(amountInr * 100);
  const provider = await getPaymentProviderSync();
  const receipt = `prm_${userId}_${Date.now().toString(36)}`.slice(0, 40);
  const order = await provider.createOrder({
    amountPaise: Math.max(amountPaise, promo?.percentOff === 100 ? 0 : 100),
    currency: plan.currency || 'INR',
    receipt,
    notes: { userId: String(userId), planId: plan.id, promo: promo?.code || '' },
  });

  // 100% off → activate without charge
  if (amountPaise === 0 || promo?.percentOff === 100) {
    const activated = activateSubscription({
      userId,
      planId: plan.id,
      provider: provider.name,
      orderId: order.id,
      paymentId: 'promo_zero',
      promoCode: promo?.code,
    });
    return { ok: true, freeActivation: true, ...activated, client: provider.getClientConfig() };
  }

  const state = readState();
  state.orders[order.id] = {
    orderId: order.id,
    userId: String(userId),
    planId: plan.id,
    amountPaise,
    promoCode: promo?.code || null,
    status: 'created',
    createdAt: new Date().toISOString(),
  };
  if (promo?.code) {
    const p = state.promos[promo.code];
    if (p && !p.redeemedBy.includes(String(userId))) p.redeemedBy.push(String(userId));
  }
  writeState(state);

  return {
    ok: true,
    order,
    plan,
    amountInr,
    client: provider.getClientConfig(),
    prefill: { email, name },
  };
}

export function activateSubscription({
  userId,
  planId,
  provider,
  orderId,
  paymentId,
  promoCode,
  method,
}) {
  const plan = getPlan(planId) || getPlan('premium_monthly');
  const now = new Date();
  const periodEnd = addInterval(now, plan.interval === 'yearly' ? 'yearly' : 'monthly');
  const state = readState();
  const sub = {
    userId: String(userId),
    planId: plan.id,
    status: 'active',
    currentPeriodStart: now.toISOString(),
    currentPeriodEnd: periodEnd.toISOString(),
    cancelAtPeriodEnd: false,
    provider: provider || 'razorpay',
    lastOrderId: orderId || null,
    lastPaymentId: paymentId || null,
    paymentMethod: method || null,
    promoCode: promoCode || null,
    updatedAt: now.toISOString(),
  };
  state.subscriptions[String(userId)] = sub;
  if (orderId && state.orders[orderId]) {
    state.orders[orderId].status = 'paid';
    state.orders[orderId].paymentId = paymentId;
  }
  const invoice = {
    id: `inv_${Date.now().toString(36)}`,
    userId: String(userId),
    planId: plan.id,
    amountInr: plan.priceInr,
    currency: plan.currency || 'INR',
    orderId: orderId || null,
    paymentId: paymentId || null,
    status: 'paid',
    createdAt: now.toISOString(),
    receiptUrl: null,
  };
  state.invoices.unshift(invoice);
  state.invoices = state.invoices.slice(0, 500);
  writeState(state);
  incrementFeatureAnalytics('premium_subscribe');
  return { subscription: normalizeSubscription(sub), invoice, entitlements: getEntitlements(userId) };
}

export async function confirmCheckoutPayment({
  userId,
  orderId,
  paymentId,
  signature,
}) {
  const state = readState();
  const order = state.orders[orderId];
  if (!order || String(order.userId) !== String(userId)) {
    return { ok: false, error: 'Order not found' };
  }
  const provider = await getPaymentProviderSync();
  const verified = await provider.verifyPayment({ orderId, paymentId, signature });
  if (!verified.ok) return { ok: false, error: verified.error || 'Verification failed' };
  const result = activateSubscription({
    userId,
    planId: order.planId,
    provider: provider.name,
    orderId,
    paymentId,
    promoCode: order.promoCode,
  });
  return { ok: true, ...result };
}

export async function handleWebhookEvent(rawBody, signature, parsed) {
  const provider = await getPaymentProviderSync();
  if (provider.name === 'razorpay' && !provider.verifyWebhookSignature(rawBody, signature)) {
    return { ok: false, error: 'Invalid webhook signature' };
  }
  const event = parsed?.event || parsed?.type;
  const payload = parsed?.payload || parsed;
  if (event === 'payment.captured' || event === 'order.paid') {
    const payment = payload?.payment?.entity || payload?.payment || {};
    const orderId = payment.order_id || payload?.order?.entity?.id;
    const paymentId = payment.id;
    const state = readState();
    const order = orderId ? state.orders[orderId] : null;
    if (order && order.status !== 'paid') {
      activateSubscription({
        userId: order.userId,
        planId: order.planId,
        provider: provider.name,
        orderId,
        paymentId,
        promoCode: order.promoCode,
        method: payment.method,
      });
    }
  }
  if (event === 'payment.failed' || event === 'subscription.charged') {
    const notes = payload?.payment?.entity?.notes || {};
    const userId = notes.userId;
    if (userId) {
      const state = readState();
      const sub = state.subscriptions[String(userId)];
      if (sub && sub.status === 'active') {
        const grace = new Date();
        grace.setDate(grace.getDate() + GRACE_DAYS);
        sub.status = 'grace';
        sub.gracePeriodEnd = grace.toISOString();
        state.subscriptions[String(userId)] = sub;
        writeState(state);
        incrementFeatureAnalytics('premium_payment_fail');
      }
    }
  }
  return { ok: true };
}

export function cancelSubscription(userId, { immediate = false } = {}) {
  const state = readState();
  const sub = state.subscriptions[String(userId)];
  if (!sub || sub.planId === 'free') return { ok: false, error: 'No active premium subscription' };
  if (immediate) {
    sub.status = 'cancelled';
    sub.currentPeriodEnd = new Date().toISOString();
    sub.cancelAtPeriodEnd = false;
  } else {
    sub.cancelAtPeriodEnd = true;
    sub.status = 'cancelled';
  }
  sub.updatedAt = new Date().toISOString();
  state.subscriptions[String(userId)] = sub;
  writeState(state);
  incrementFeatureAnalytics('premium_cancel');
  return { ok: true, subscription: normalizeSubscription(sub), entitlements: getEntitlements(userId) };
}

export function resumeSubscription(userId) {
  const state = readState();
  const sub = state.subscriptions[String(userId)];
  if (!sub) return { ok: false, error: 'No subscription' };
  const end = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : 0;
  if (!end || Date.now() > end) return { ok: false, error: 'Subscription period ended — renew instead' };
  sub.cancelAtPeriodEnd = false;
  sub.status = 'active';
  sub.updatedAt = new Date().toISOString();
  state.subscriptions[String(userId)] = sub;
  writeState(state);
  return { ok: true, subscription: normalizeSubscription(sub), entitlements: getEntitlements(userId) };
}

export function manualGrant({ userId, planId = 'premium_monthly', days = 30, actor }) {
  const plan = getPlan(planId) || getPlan('premium_monthly');
  const now = new Date();
  const end = new Date(now.getTime() + Number(days) * 24 * 60 * 60 * 1000);
  const state = readState();
  state.subscriptions[String(userId)] = {
    userId: String(userId),
    planId: plan.id,
    status: 'manual_grant',
    currentPeriodEnd: end.toISOString(),
    cancelAtPeriodEnd: false,
    provider: 'manual',
    grantedBy: actor || 'super_admin',
    updatedAt: now.toISOString(),
  };
  writeState(state);
  appendAuditLog({
    actor: actor || 'Super Admin',
    role: 'super_admin',
    action: 'premium_grant',
    target: String(userId),
    details: `${plan.id} for ${days}d`,
  });
  return getEntitlements(userId);
}

export function manualRevoke({ userId, actor }) {
  const state = readState();
  state.subscriptions[String(userId)] = {
    userId: String(userId),
    planId: 'free',
    status: 'revoked',
    currentPeriodEnd: new Date().toISOString(),
    cancelAtPeriodEnd: false,
    provider: 'manual',
    revokedBy: actor || 'super_admin',
    updatedAt: new Date().toISOString(),
  };
  writeState(state);
  appendAuditLog({
    actor: actor || 'Super Admin',
    role: 'super_admin',
    action: 'premium_revoke',
    target: String(userId),
    details: 'revoked',
  });
  return getEntitlements(userId);
}

export async function adminRefund({ paymentId, amountPaise, reason, actor, userId }) {
  const provider = await getPaymentProviderSync();
  const refund = await provider.refund({ paymentId, amountPaise, reason });
  const state = readState();
  state.refunds.unshift({
    id: refund.id || `rfnd_${Date.now()}`,
    paymentId,
    amountPaise: amountPaise || null,
    reason,
    userId: userId || null,
    actor: actor || 'super_admin',
    at: new Date().toISOString(),
    raw: refund,
  });
  state.refunds = state.refunds.slice(0, 200);
  writeState(state);
  appendAuditLog({
    actor: actor || 'Super Admin',
    role: 'super_admin',
    action: 'premium_refund',
    target: paymentId,
    details: reason || '',
  });
  return refund;
}

export function recordSkip(userId) {
  const ent = getEntitlements(userId);
  if (ent.perks.unlimitedSkips) return { allowed: true, remaining: null };
  const state = readState();
  const hourKey = new Date().toISOString().slice(0, 13);
  const key = `${userId}:${hourKey}`;
  const used = (state.skipCounters[key] || 0) + 1;
  state.skipCounters[key] = used;
  // prune old keys
  for (const k of Object.keys(state.skipCounters)) {
    if (!k.endsWith(hourKey) && state.skipCounters[k]) {
      /* keep current hour only roughly */
    }
  }
  writeState(state);
  const limit = ent.perks.skipLimitPerHour ?? FREE_SKIP_LIMIT;
  return { allowed: used <= limit, remaining: Math.max(0, limit - used), used, limit };
}

export function getRevenueDashboard() {
  const state = readState();
  const subs = Object.values(state.subscriptions);
  const active = subs.filter((s) => normalizeSubscription(s)?.entitled);
  const cancelled = subs.filter((s) => s.status === 'cancelled' || s.status === 'revoked');
  const paidInvoices = state.invoices.filter((i) => i.status === 'paid');
  const revenueInr = paidInvoices.reduce((sum, i) => sum + (Number(i.amountInr) || 0), 0);
  const trials = subs.filter((s) => s.status === 'trialing').length;
  return {
    activeSubscribers: active.length,
    cancelledCount: cancelled.length,
    churnRate:
      active.length + cancelled.length > 0
        ? Number(((cancelled.length / (active.length + cancelled.length)) * 100).toFixed(1))
        : 0,
    revenueInr,
    invoiceCount: paidInvoices.length,
    trials,
    conversionApprox:
      Object.keys(state.trialFingerprints).length > 0
        ? Number(((active.length / Math.max(1, Object.keys(state.trialFingerprints).length)) * 100).toFixed(1))
        : null,
    refunds: state.refunds.length,
    updatedAt: state.updatedAt,
  };
}

export async function ensurePremiumTables() {
  if (!isDatabaseOnline() || !pool) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS premium_subscriptions (
        user_id VARCHAR(64) PRIMARY KEY,
        plan_id VARCHAR(64) NOT NULL,
        status VARCHAR(32) NOT NULL,
        payload LONGTEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS razorpay_orders (
        order_id VARCHAR(128) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL,
        plan_id VARCHAR(64) NOT NULL,
        amount_paise INT NOT NULL,
        status VARCHAR(32) NOT NULL,
        payload LONGTEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    try {
      await pool.query(`ALTER TABLE songs ADD COLUMN explicit_content TINYINT(1) NOT NULL DEFAULT 0`);
    } catch (_) {}
  } catch (err) {
    console.warn('premium tables:', err.message);
  }
}
