// Ответы на опросы качества: NPS (0–10), CSAT (1–5), CES (1–7)
const express = require('express');
const db = require('../db/db');
const { authRequired } = require('../middleware/auth');
const { track } = require('../analytics');
const { assignGroup } = require('../abtest');

const router = express.Router();

const SCALES = { nps: [0, 10], csat: [1, 5], ces: [1, 7] };
const CONTEXTS = ['onboarding', 'manual_input', 'first_footprint', 'recommendation', 'day14'];

router.post('/', authRequired, (req, res) => {
  const { kind, score, context } = req.body || {};
  const scale = SCALES[kind];
  if (!scale) return res.status(400).json({ error: 'kind: nps | csat | ces' });
  if (!Number.isInteger(score) || score < scale[0] || score > scale[1]) {
    return res.status(400).json({ error: `score для ${kind}: целое от ${scale[0]} до ${scale[1]}` });
  }
  if (!CONTEXTS.includes(context)) {
    return res.status(400).json({ error: 'Неизвестный context', allowed: CONTEXTS });
  }

  db.prepare('INSERT INTO feedback (user_id, kind, score, context) VALUES (?, ?, ?, ?)').run(
    req.userId,
    kind,
    score,
    context
  );
  track('survey_answered', {
    userId: req.userId,
    deviceId: req.get('X-Device-Id'),
    props: { kind, score, context, ab_group: assignGroup(req.userId) }
  });
  res.status(201).json({ ok: true });
});

// Какие опросы пользователь уже проходил — чтобы фронтенд не спрашивал повторно
router.get('/answered', authRequired, (req, res) => {
  const rows = db
    .prepare('SELECT DISTINCT kind, context FROM feedback WHERE user_id = ?')
    .all(req.userId);
  res.json({ answered: rows.map((r) => `${r.kind}:${r.context}`) });
});

module.exports = router;
