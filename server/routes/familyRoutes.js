import { body, validationResult } from 'express-validator';
import { requireAuth, requireStaff } from '../middleware/authJwt.js';
import { authLimiter, apiLimiter } from '../middleware/security.js';
import {
  listProfiles,
  createProfile,
  setActiveProfile,
  setParentalPin,
  verifyPin,
  updateProfileSettings,
  updateParentalControls,
  recordProfileListen,
  getKidsGate,
  parentalWeeklySummary,
  kidsProfilesCount,
} from '../familyService.js';
import { incrementFeatureAnalytics } from '../featureAnalyticsService.js';
import pool, { isDatabaseOnline } from '../db.js';

function validate(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, error: errors.array()[0]?.msg || 'Invalid request' });
    return false;
  }
  return true;
}

export function registerFamilyRoutes(app) {
  app.get('/api/family/profiles', requireAuth, apiLimiter, (req, res) => {
    res.json({ success: true, ...listProfiles(req.auth.userId) });
  });

  app.get('/api/family/kids-gate', requireAuth, apiLimiter, (req, res) => {
    res.json({ success: true, gate: getKidsGate(req.auth.userId) });
  });

  app.post(
    '/api/family/profiles',
    requireAuth,
    authLimiter,
    body('name').isString().trim().notEmpty(),
    (req, res) => {
      if (!validate(req, res)) return;
      const result = createProfile(req.auth.userId, {
        name: req.body.name,
        avatar: req.body.avatar,
        kids: !!req.body.kids,
      });
      if (!result.ok) return res.status(400).json({ success: false, error: result.error });
      return res.json({ success: true, ...result });
    }
  );

  app.post(
    '/api/family/switch',
    requireAuth,
    authLimiter,
    body('profileId').isString().notEmpty(),
    (req, res) => {
      if (!validate(req, res)) return;
      const result = setActiveProfile(req.auth.userId, req.body.profileId, { pin: req.body.pin });
      if (!result.ok) return res.status(400).json({ success: false, error: result.error });
      return res.json({ success: true, ...result, gate: getKidsGate(req.auth.userId) });
    }
  );

  app.post(
    '/api/family/pin',
    requireAuth,
    authLimiter,
    body('pin').isString().notEmpty(),
    (req, res) => {
      if (!validate(req, res)) return;
      const result = setParentalPin(req.auth.userId, req.body.pin, { currentPin: req.body.currentPin });
      if (!result.ok) return res.status(400).json({ success: false, error: result.error });
      return res.json({ success: true, ...result });
    }
  );

  app.post(
    '/api/family/pin/verify',
    requireAuth,
    authLimiter,
    body('pin').isString().notEmpty(),
    (req, res) => {
      if (!validate(req, res)) return;
      const result = verifyPin(req.auth.userId, req.body.pin);
      if (!result.ok) return res.status(400).json({ success: false, ...result });
      return res.json({ success: true });
    }
  );

  app.patch(
    '/api/family/profiles/:id',
    requireAuth,
    authLimiter,
    body('pin').isString().notEmpty(),
    (req, res) => {
      if (!validate(req, res)) return;
      const result = updateProfileSettings(req.auth.userId, req.params.id, req.body, { pin: req.body.pin });
      if (!result.ok) return res.status(400).json({ success: false, error: result.error });
      return res.json({ success: true, ...result });
    }
  );

  app.put(
    '/api/family/parental',
    requireAuth,
    authLimiter,
    body('pin').isString().notEmpty(),
    (req, res) => {
      if (!validate(req, res)) return;
      const result = updateParentalControls(req.auth.userId, req.body.parental || req.body, {
        pin: req.body.pin,
      });
      if (!result.ok) return res.status(400).json({ success: false, error: result.error });
      return res.json({ success: true, ...result });
    }
  );

  app.post('/api/family/listen', requireAuth, apiLimiter, (req, res) => {
    const result = recordProfileListen(req.auth.userId, {
      profileId: req.body.profileId,
      seconds: req.body.seconds,
      trackId: req.body.trackId,
      title: req.body.title,
    });
    res.json({ success: true, ...result });
  });

  app.get('/api/family/parental/summary', requireAuth, apiLimiter, (req, res) => {
    res.json({ success: true, kids: parentalWeeklySummary(req.auth.userId) });
  });

  app.get('/api/admin/family/stats', requireStaff, (_req, res) => {
    res.json({ success: true, kidsProfiles: kidsProfilesCount() });
  });

  app.get('/api/admin/content/explicit', requireStaff, async (_req, res) => {
    if (!isDatabaseOnline() || !pool) {
      return res.json({ success: true, tracks: [], offline: true });
    }
    try {
      const [rows] = await pool.query(
        `SELECT id, title, artist, album, IFNULL(explicit_content, 0) AS explicit_content
         FROM songs ORDER BY updated_at DESC LIMIT 100`
      );
      res.json({ success: true, tracks: rows || [] });
    } catch (err) {
      // updated_at may not exist
      try {
        const [rows] = await pool.query(
          `SELECT id, title, artist, album, IFNULL(explicit_content, 0) AS explicit_content
           FROM songs LIMIT 100`
        );
        res.json({ success: true, tracks: rows || [] });
      } catch (e2) {
        res.status(500).json({ success: false, error: e2.message });
      }
    }
  });

  app.post(
    '/api/admin/content/explicit',
    requireStaff,
    body('trackId').notEmpty(),
    body('explicit').isBoolean(),
    async (req, res) => {
      if (!validate(req, res)) return;
      if (!isDatabaseOnline() || !pool) {
        return res.status(503).json({ success: false, error: 'Database offline' });
      }
      try {
        try {
          await pool.query(`ALTER TABLE songs ADD COLUMN explicit_content TINYINT(1) NOT NULL DEFAULT 0`);
        } catch (_) {}
        await pool.query(`UPDATE songs SET explicit_content = ? WHERE id = ?`, [
          req.body.explicit ? 1 : 0,
          req.body.trackId,
        ]);
        incrementFeatureAnalytics('explicit_tag');
        res.json({ success: true });
      } catch (err) {
        res.status(500).json({ success: false, error: err.message });
      }
    }
  );
}
