import express from 'express';
import { body, validationResult } from 'express-validator';
import { requireAuth, requireStaff } from '../middleware/authJwt.js';
import { authLimiter, apiLimiter } from '../middleware/security.js';
import {
  listPlans,
  updatePlans,
  getEntitlements,
  getSubscription,
  listInvoices,
  applyPromo,
  startFreeTrial,
  createCheckoutOrder,
  confirmCheckoutPayment,
  handleWebhookEvent,
  cancelSubscription,
  resumeSubscription,
  manualGrant,
  manualRevoke,
  adminRefund,
  recordSkip,
  getRevenueDashboard,
  ensurePremiumTables,
} from '../premiumService.js';
import { getPaymentProviderSync } from '../payments/provider.js';

function requireSuperAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (String(req.auth?.role || '').toLowerCase() !== 'super_admin') {
      return res.status(403).json({ success: false, error: 'Super Admin required' });
    }
    return next();
  });
}

function validate(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, error: errors.array()[0]?.msg || 'Invalid request' });
    return false;
  }
  return true;
}

export function registerPremiumRoutes(app) {
  ensurePremiumTables().catch(() => {});

  app.get('/api/premium/plans', apiLimiter, (_req, res) => {
    res.json({ success: true, plans: listPlans() });
  });

  app.get('/api/premium/client-config', apiLimiter, async (_req, res) => {
    const provider = await getPaymentProviderSync();
    res.json({ success: true, ...provider.getClientConfig() });
  });

  app.get('/api/premium/entitlements', requireAuth, (req, res) => {
    const entitlements = getEntitlements(req.auth.userId);
    res.json({
      success: true,
      entitlements,
      subscription: getSubscription(req.auth.userId),
      invoices: listInvoices(req.auth.userId).slice(0, 20),
    });
  });

  app.post(
    '/api/premium/promo/validate',
    requireAuth,
    authLimiter,
    body('code').isString().trim().notEmpty(),
    (req, res) => {
      if (!validate(req, res)) return;
      const result = applyPromo(req.body.code, req.auth.userId);
      if (!result.ok) return res.status(400).json({ success: false, error: result.error });
      return res.json({ success: true, promo: result.promo });
    }
  );

  app.post(
    '/api/premium/trial',
    requireAuth,
    authLimiter,
    body('planId').optional().isString(),
    async (req, res) => {
      if (!validate(req, res)) return;
      const result = startFreeTrial({
        userId: req.auth.userId,
        deviceId: req.auth.deviceId || req.headers['x-device-id'],
        ip: req.ip,
        planId: req.body.planId || 'premium_monthly',
      });
      if (!result.ok) return res.status(400).json({ success: false, error: result.error });
      return res.json({ success: true, ...result });
    }
  );

  app.post(
    '/api/premium/checkout',
    requireAuth,
    authLimiter,
    body('planId').isString().notEmpty(),
    body('promoCode').optional().isString(),
    async (req, res) => {
      if (!validate(req, res)) return;
      try {
        const result = await createCheckoutOrder({
          userId: req.auth.userId,
          planId: req.body.planId,
          promoCode: req.body.promoCode,
          email: req.auth.email,
          name: req.auth.name,
        });
        if (!result.ok) return res.status(400).json({ success: false, error: result.error });
        return res.json({ success: true, ...result });
      } catch (err) {
        return res.status(502).json({ success: false, error: err.message });
      }
    }
  );

  app.post(
    '/api/premium/confirm',
    requireAuth,
    authLimiter,
    body('orderId').isString().notEmpty(),
    body('paymentId').isString().notEmpty(),
    body('signature').isString().notEmpty(),
    async (req, res) => {
      if (!validate(req, res)) return;
      const result = await confirmCheckoutPayment({
        userId: req.auth.userId,
        orderId: req.body.orderId,
        paymentId: req.body.paymentId,
        signature: req.body.signature,
      });
      if (!result.ok) return res.status(400).json({ success: false, error: result.error });
      return res.json({ success: true, ...result });
    }
  );

  // Mock checkout complete (dev / mock provider only)
  app.post(
    '/api/premium/mock-complete',
    requireAuth,
    authLimiter,
    body('orderId').isString().notEmpty(),
    async (req, res) => {
      if (!validate(req, res)) return;
      const provider = await getPaymentProviderSync();
      if (provider.name !== 'mock') {
        return res.status(403).json({ success: false, error: 'Mock complete only in mock mode' });
      }
      const result = await confirmCheckoutPayment({
        userId: req.auth.userId,
        orderId: req.body.orderId,
        paymentId: `pay_mock_${Date.now().toString(36)}`,
        signature: 'mock_sig',
      });
      if (!result.ok) return res.status(400).json({ success: false, error: result.error });
      return res.json({ success: true, ...result });
    }
  );

  app.post('/api/premium/cancel', requireAuth, authLimiter, (req, res) => {
    const result = cancelSubscription(req.auth.userId, { immediate: !!req.body?.immediate });
    if (!result.ok) return res.status(400).json({ success: false, error: result.error });
    return res.json({ success: true, ...result });
  });

  app.post('/api/premium/resume', requireAuth, authLimiter, (req, res) => {
    const result = resumeSubscription(req.auth.userId);
    if (!result.ok) return res.status(400).json({ success: false, error: result.error });
    return res.json({ success: true, ...result });
  });

  app.post('/api/premium/skip', requireAuth, apiLimiter, (req, res) => {
    const result = recordSkip(req.auth.userId);
    if (!result.allowed) {
      return res.status(429).json({
        success: false,
        error: 'Skip limit reached on Free plan. Upgrade for unlimited skips.',
        ...result,
      });
    }
    return res.json({ success: true, ...result });
  });

  // Razorpay webhook — raw body captured in index.js middleware for this path
  app.post('/api/payments/razorpay/webhook', async (req, res) => {
    try {
      const signature = req.headers['x-razorpay-signature'];
      const raw = req.rawBody || JSON.stringify(req.body || {});
      const parsed = typeof req.body === 'object' ? req.body : JSON.parse(String(raw || '{}'));
      const result = await handleWebhookEvent(raw, signature, parsed);
      if (!result.ok) return res.status(400).json(result);
      return res.json({ success: true });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/admin/premium/revenue', requireStaff, (_req, res) => {
    res.json({ success: true, dashboard: getRevenueDashboard() });
  });

  app.put('/api/admin/premium/plans', requireSuperAdmin, (req, res) => {
    try {
      const plans = updatePlans(req.body?.plans, {
        actor: req.auth.name || req.auth.email,
        role: req.auth.role,
      });
      res.json({ success: true, plans });
    } catch (err) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.post(
    '/api/admin/premium/grant',
    requireSuperAdmin,
    body('userId').notEmpty(),
    body('days').optional().isInt({ min: 1, max: 3650 }),
    (req, res) => {
      if (!validate(req, res)) return;
      const entitlements = manualGrant({
        userId: req.body.userId,
        planId: req.body.planId || 'premium_monthly',
        days: req.body.days || 30,
        actor: req.auth.name || req.auth.email,
      });
      res.json({ success: true, entitlements });
    }
  );

  app.post(
    '/api/admin/premium/revoke',
    requireSuperAdmin,
    body('userId').notEmpty(),
    (req, res) => {
      if (!validate(req, res)) return;
      const entitlements = manualRevoke({
        userId: req.body.userId,
        actor: req.auth.name || req.auth.email,
      });
      res.json({ success: true, entitlements });
    }
  );

  app.post(
    '/api/admin/premium/refund',
    requireSuperAdmin,
    body('paymentId').isString().notEmpty(),
    async (req, res) => {
      if (!validate(req, res)) return;
      try {
        const refund = await adminRefund({
          paymentId: req.body.paymentId,
          amountPaise: req.body.amountPaise,
          reason: req.body.reason,
          userId: req.body.userId,
          actor: req.auth.name || req.auth.email,
        });
        res.json({ success: true, refund });
      } catch (err) {
        res.status(502).json({ success: false, error: err.message });
      }
    }
  );
}
