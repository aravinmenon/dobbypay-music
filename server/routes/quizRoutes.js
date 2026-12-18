import { body, validationResult } from 'express-validator';
import { requireAuth } from '../middleware/authJwt.js';
import { authLimiter, apiLimiter } from '../middleware/security.js';
import {
  startQuizSession,
  startQuestionTimer,
  submitAnswer,
  finishSession,
  getLeaderboard,
  getBadges,
  quizParticipationCount,
} from '../quizService.js';
import { incrementFeatureAnalytics } from '../featureAnalyticsService.js';

function validate(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, error: errors.array()[0]?.msg || 'Invalid request' });
    return false;
  }
  return true;
}

export function registerQuizRoutes(app) {
  app.post(
    '/api/quiz/start',
    requireAuth,
    authLimiter,
    body('mode').optional().isIn(['guess_song', 'finish_lyric', 'name_movie', 'mixed']),
    body('difficulty').optional().isIn(['easy', 'medium', 'hard']),
    async (req, res) => {
      if (!validate(req, res)) return;
      const result = await startQuizSession({
        userId: req.auth.userId,
        mode: req.body.mode || 'guess_song',
        difficulty: req.body.difficulty || 'medium',
        language: req.body.language,
        decade: req.body.decade,
        daily: !!req.body.daily,
        questionCount: Math.min(10, Math.max(3, Number(req.body.questionCount) || 5)),
      });
      if (!result.ok) return res.status(400).json({ success: false, error: result.error });
      return res.json({ success: true, ...result });
    }
  );

  app.post(
    '/api/quiz/question/start',
    requireAuth,
    apiLimiter,
    body('sessionId').isString().notEmpty(),
    body('questionId').isString().notEmpty(),
    (req, res) => {
      if (!validate(req, res)) return;
      const result = startQuestionTimer(req.body.sessionId, req.body.questionId, req.auth.userId);
      if (!result.ok) return res.status(400).json({ success: false, error: result.error });
      return res.json({ success: true, ...result });
    }
  );

  app.post(
    '/api/quiz/answer',
    requireAuth,
    authLimiter,
    body('sessionId').isString().notEmpty(),
    body('questionId').isString().notEmpty(),
    body('answer').isString().notEmpty(),
    (req, res) => {
      if (!validate(req, res)) return;
      const result = submitAnswer({
        sessionId: req.body.sessionId,
        questionId: req.body.questionId,
        answer: req.body.answer,
        userId: req.auth.userId,
      });
      if (!result.ok) return res.status(400).json({ success: false, error: result.error });
      return res.json({ success: true, ...result });
    }
  );

  app.post(
    '/api/quiz/finish',
    requireAuth,
    authLimiter,
    body('sessionId').isString().notEmpty(),
    (req, res) => {
      if (!validate(req, res)) return;
      const result = finishSession({
        sessionId: req.body.sessionId,
        userId: req.auth.userId,
        displayName: req.auth.name || req.auth.email,
      });
      if (!result.ok) return res.status(400).json({ success: false, error: result.error });
      return res.json({ success: true, ...result });
    }
  );

  app.get('/api/quiz/leaderboard', requireAuth, apiLimiter, (req, res) => {
    const scope = String(req.query.scope || 'daily');
    res.json({
      success: true,
      leaderboard: getLeaderboard({ scope, userId: req.auth.userId }),
      badges: getBadges(req.auth.userId),
    });
  });

  app.post('/api/cast/session', requireAuth, apiLimiter, (req, res) => {
    incrementFeatureAnalytics('cast_session');
    res.json({ success: true });
  });

  app.get('/api/quiz/stats', requireAuth, (_req, res) => {
    res.json({ success: true, participation: quizParticipationCount() });
  });
}
