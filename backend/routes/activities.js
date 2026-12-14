const express = require('express');
const db = require('../db/db');
const { authRequired } = require('../middleware/auth');
const { calcCO2 } = require('../db/factors');
const { events } = require('../metrics');
const { track } = require('../analytics');

const router = express.Router();

// Добавление активности (ручной ввод ИЛИ fallback, если авто-синк недоступен)
router.post('/', authRequired, (req, res) => {
  const { category, subtype, amount, synced_manually = true } = req.body;
  if (!category || !subtype || amount === undefined) {
    return res.status(400).json({ error: 'Укажите category, subtype и amount' });
  }

  let co2_kg;
  try {
    co2_kg = calcCO2(category, subtype, amount);
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }

  const unitMap = { transport: 'км', food: 'приём пищи', energy: 'кВт·ч' };

  const info = db
    .prepare(
      `INSERT INTO activities (user_id, category, subtype, amount, unit, co2_kg, synced_manually)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(req.userId, category, subtype, amount, unitMap[category], co2_kg, synced_manually ? 1 : 0);
  events.activityCreated(category, !!synced_manually, co2_kg);
  track('footprint_calculated', {
    userId: req.userId,
    deviceId: req.get('X-Device-Id'),
    props: { co2_value: co2_kg, category, data_source: synced_manually ? 'manual' : 'auto' }
  });

  // достижение "первый шаг"
  const already = db
    .prepare(
      `SELECT 1 FROM user_achievements ua
       JOIN achievements a ON a.id = ua.achievement_id
       WHERE ua.user_id = ? AND a.code = 'first_step'`
    )
    .get(req.userId);
  if (!already) {
    const ach = db.prepare('SELECT id FROM achievements WHERE code = ?').get('first_step');
    if (ach) {
      const added = db
        .prepare('INSERT OR IGNORE INTO user_achievements (user_id, achievement_id) VALUES (?, ?)')
        .run(req.userId, ach.id);
      if (added.changes > 0) {
        events.achievementEarned('first_step');
        track('badge_earned', { userId: req.userId, props: { badge_id: 'first_step' } });
      }
    }
  }

  res.status(201).json({
    activity: {
      id: info.lastInsertRowid,
      category,
      subtype,
      amount,
      co2_kg,
      synced_manually: !!synced_manually
    }
  });
});

router.get('/', authRequired, (req, res) => {
  const activities = db
    .prepare('SELECT * FROM activities WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(req.userId);
  res.json({ activities });
});

module.exports = router;
